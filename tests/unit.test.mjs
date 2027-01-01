import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { classifySelfSignup, organizerUids, pushCopy } = require('../functions/logic.js');
import { parseMatchesFromText as p, parsePlayedMatchesFromText } from '../js/parser.js';
import { normalizePhone, waLink, waSendUrl } from '../js/phone.js';
import { allocateAcrossDebts, annulCreditDeltas, autoCreditExcess, autoCreditTake, collectedLine, findPlayerPayBatch, formatARS, mineAddedLabel, organizerDayCash, organizerReceipts, parseAmount, payBatchAddedPending, payBatchPendingPeers, payBatchSnapshot, paymentFailureText, paymentParts, paymentRecord, paymentShares, paymentStatusText, paymentWithoutShare, pendingStatusText, receivePendingTransfer, revertPayBatch, settleOldestDebts, settlementSummary, splitLeftoverCredit, writePaymentsInOrder } from '../js/payments.js';
import { FirebaseStore, createDemoStore, isFirebaseConfigured, listenDeniedPlan, mergeDocsById, nextPlayerCount } from '../js/store.js';
import { CONFIRM_LISTEN, PLAYER_LISTEN, RECENT_LISTEN_DAYS, USAGE_FLUSH_MS, UsageMeter, meterFirestore, playerCountSweep, quotaDay, recentCutoff, usageFlushDecision, usageLevel, usageSummary, writeFailureText } from '../js/usage.js';
import { refuseRealTarget, refuseUnlessEmulator } from './no-real-firebase.mjs';
import { firebaseConfig as productionConfig } from '../config.js';
import { ADMIN_EMAIL as trialAdminEmail, FCM_VAPID_KEY as trialVapid, GOOGLE_DRIVE_CLIENT_ID as trialDriveClientId, firebaseConfig as trialConfig } from '../config.prueba.js';
import { PRODUCTION_ORIGIN, PRODUCTION_PROJECT_ID, TRIAL_STORAGE_PREFIX, blocksProductionFirebase, isTrialPath, publicAppOriginFrom } from '../js/trial.js';
import { moveWaiting, nextWaitOrder, overflowPatches, rosterSplit, sortWaiting } from '../js/waiting.js';
import { SUSPENDED_TEXT, capitalizeWords, cleanShortName, displayName, fullNameBehind, givenName, nickOf, personKey, phoneIdentity, playerMatchesPerson, rosterForOrganizer, rosterHit, rosterInMatchMessage, rosterMatchCount, searchRoster, visibleRosterHits, visibleRosterPhone, withPendingRoster } from '../js/roster.js';
import { bajaDeduction, bajaPreview, bajaReasonText, behaviorLine, behaviorScore, behaviorTimeline, faltaReasonText, formatBehaviorPoints, formatBehaviorScore, parseBajaPoints, parseBehaviorPoints, removalDeducts, stepPointInput } from '../js/behavior.js';
import { isSelfPending, matchOpenToRoster, occupiesSpot, pendingSelfSignups, selfRowAction, selfSignupRows, signupLimitFrom, signupLimitRecord, signupRateDecision } from '../js/self-signup.js';
import { confirmBannerText, confirmWhatsAppText, unseenConfirmations } from '../js/confirm-notice.js';
import { iosPushHint, playerPushAvailable, registerOrganizerPush, registerPlayerPush } from '../js/push.js';
import { GUEST_CANNOT_INVITE, alreadyInMatch, attachRosterGuest, firstDuplicate, groupByInviter, inviteBlock, isAutoGuestName, placeGroup, resolveFriendNames, rootInviterId, sameDayPromoGuestNickPatches, sameDayPromoGuestRenames, sameDayPromoGuestTwins, waitWarning } from '../js/guests.js';
import { phoneKey, sha256Hex } from '../js/privacy.js';
import { HISTORY_PAGE, currentMatches, filterLevelTyping, formatLevel, guestListenPlan, historyBounds, historyWindow, keptSignupIds, levelCaretAfterStep, levelStepSide, matchAlreadyPlayed, matchQueryPlan, matchSignupState, parseLevel, pastMatches, playerRecord, playerStats, playerVisibleBackfill, rosterDeleteReasons, sortedNotes, splitNear, stepLevel, storedLevel, upcomingMatches } from '../js/profile.js';
import { addedByOrganizer, amountOwed, matchDebtCounts, mineSummary, monthLabel, organizerMatchDebt, organizerTotals, owesOrganizer, paymentLedger, paymentsSummary, pendingTransfers, playerDebt, signupLedger } from '../js/ledger.js';
import { chunkList, dayMoneyReady, rosterDatesOf } from '../js/roster-load.js';
import { compensationDoneDates, countedForMoney, countedGoals, daySignupSummary, diaDatesForOrganizer, matchOrganizedBy, matchTake, organizerDayShare, organizerShareByPeriod, organizerViewTake, periodBuckets, playerOrganizerMonths, signupOrganizerUid } from '../js/stats.js';
import { usualPlayers } from '../js/regulars.js';
import { canSeeLog, editorsOf, inLogRange, logText, matchEditDetail, pagoEntry, pagoMatchText, paymentLines, playerLogFields, setDefaultLogStaff, weekRange } from '../js/log.js';
import { activityNoticeText, activityNotices } from '../js/notify.js';
import { planRows } from '../js/settle.js';
import { dayCompensation, reconcileTransfers } from '../js/compensate.js';
import { autoCreditPassKey, canOfferCredit, creditAgainstDebts, creditAvailableLine, creditBalance, creditBalances, creditDocId, creditLine, creditLoadSummary, creditPanelRows, creditReturnPlan, nextCredit, retroactiveCreditIds } from '../js/credit.js';
import { canonicalOrganizerName, organizerChoices, organizerNames, organizerSlug, sameOrganizer, sameOrganizerIdentity } from '../js/organizers.js';
import { EDIT_LOCK_TEXT, canEditPlayer, canEditRoster } from '../js/edit-lock.js';
import { allocateGuestPromo, normalizePrices, parsePriceInput, playerPromoKey, priceOfMatch, promoForPlayer, promoOffer, promoRefundAfterFree, promoSettleJoining, promoSettleLeaving, splitEven, splitPaymentAcross } from '../js/prices.js';
import { tapChose } from '../js/tap.js';
import { addDays, attendanceWhen, clockTime, compensationWhen, confirmScheduleText, confirmSlotLabel, dayMonth, matchSwitchLabel, matchTitleLabel, numericDate, shortHour, shortWeekday, todayISO, toEpoch, transferReminderText, transferReminderWhen, weekdayDate } from '../js/dates.js';
import { capacityFor, cleanCourt, courtLabel, courtMark, defaultVenueId, filterHistoryByVenues, footballLabel, footballPhrase, historyVenueOptions, matchCapacity, matchSize, matchVenueId, perTeamOf, venueChoices, venueLabel } from '../js/venues.js';
import {
  attendanceMessage, cancelLinks, cancelMessage, confirmPageUrl, confirmSlotText, confirmStatus, confirmSummary, confirmationAllowed, confirmationIdentity, confirmationRecord, matchesCrossingReminderWindow,
  sharedConfirmAnswer, upcomingConfirmSlots, visibleConfirmSlots,
  needsReminderBanner, newConfirmToken, overlayConfirmations, playersForOrganizer, promotionMessage, reminderAudience, reminderLinks, reminderMessage, unconfirmedForReminder,
  waReminderUrl, withinReminderWindow,
} from '../js/reminders.js';
import { confirmTarget, isShortCode, newShortCode, shortConfirmUrl } from '../js/short.js';
import { TEXT_SIZE_DEFAULT, TEXT_SIZES, indexFromStored, readTextSize, stepTextSize, textSizeIndex } from '../js/text-size.js';
import { addedCount, buildAccess, canAdd, canDelete, canEditAccess, canView, compensationApplies, importAccess, isRestricted, limitFor, limitMessage, matchStaff, payeeNames, publicAccess, signupForMatch, signupOptions } from '../js/access.js';
import { balanceTeams, bumpGoals, bumpScore, cyclePlayer, dropPlayer, dropPlayerOn, goaliesLeft, movePlayer, nextInGoalAt, normalizeScore, normalizeTeams, orderByGoal, orderTeamsByGoal, scoreLine, shuffleTeams, teamsBalance, teamsMessage, teamsRecord } from '../js/teams.js';
import { APP_INSTALL_URL, appShareMessage, isPlayerDeepLink, organizerMatchesTitle, playerLink } from '../js/share.js';
import {
  adminEmailConfigured, createOrganizerDemo, deleteOrganizerDemo, emptyAuthDb, loginDemo,
  sameAdminEmail, seedDemoAuth, setOrganizerActiveDemo,
} from '../js/auth.js';
import { BACKUP_LOADED_OK, BACKUP_WRITE_BATCH, COLLECTION_LABELS, RESET_STALLED, backupFilename, backupProgressText, backupReadError, backupSurfaceMessage, backupWriteError, buildBackup, parseBackup, resetProgressText, withDeadline } from '../js/backup.js';
import { DRIVE_FOLDER, DRIVE_SCOPE, driveClientId, ensureBackupFolder, forgetDriveToken, multipartBody, requestDriveToken, shareableBackupName, uploadBackupToDrive } from '../js/drive.js';

// Referencia: lunes 19/10/2026 13:00 en Buenos Aires
const now = new Date('2026-10-19T13:00:00-03:00');
const dt = (r) => r.map((x) => `${x.date} ${x.time}`);

test('la versión de prueba no usa el Firebase de producción', () => {
  assert.equal(PRODUCTION_ORIGIN, 'https://gustavofarg-hash.github.io/partidos');
  assert.equal(isTrialPath('/futbol-colegiales/'), false);
  assert.equal(isTrialPath('/futbol-colegiales/prueba/'), true);
  assert.equal(isTrialPath('/futbol-colegiales/prueba'), true);
  assert.equal(isTrialPath('/partidos/'), false);
  assert.equal(isTrialPath('/partidos/prueba/'), true);
  assert.equal(isTrialPath('/partidos/prueba'), true);
  assert.equal(publicAppOriginFrom('/futbol-colegiales/', 'https://gustavofarg-hash.github.io'), 'https://gustavofarg-hash.github.io/futbol-colegiales');
  assert.equal(publicAppOriginFrom('/futbol-colegiales/prueba/c/', 'https://gustavofarg-hash.github.io'), 'https://gustavofarg-hash.github.io/futbol-colegiales/prueba');
  assert.equal(publicAppOriginFrom('/partidos/', 'https://gustavofarg-hash.github.io'), 'https://gustavofarg-hash.github.io/partidos');
  assert.equal(publicAppOriginFrom('/partidos/prueba/c/', 'https://gustavofarg-hash.github.io'), 'https://gustavofarg-hash.github.io/partidos/prueba');
  assert.equal(publicAppOriginFrom('/', 'https://gustavofarg-hash.github.io'), PRODUCTION_ORIGIN);
  assert.equal(publicAppOriginFrom('/confirmar.html', 'http://127.0.0.1:8080'), PRODUCTION_ORIGIN);
  assert.equal(publicAppOriginFrom('/c/', 'http://127.0.0.1:8080'), PRODUCTION_ORIGIN);
  assert.equal(trialConfig.projectId, 'mis-partidos-prueba');
  assert.equal(isFirebaseConfigured(trialConfig), true);
  assert.equal(productionConfig.projectId, PRODUCTION_PROJECT_ID);
  assert.notEqual(trialConfig.projectId, productionConfig.projectId);
  assert.notEqual(trialConfig.apiKey, productionConfig.apiKey);
  assert.equal(trialAdminEmail, 'gustavof.arg@gmail.com');
  assert.equal(trialDriveClientId, '');
  assert.equal(blocksProductionFirebase('/futbol-colegiales/prueba/', PRODUCTION_PROJECT_ID), true);
  assert.equal(blocksProductionFirebase('/futbol-colegiales/prueba/', trialConfig.projectId), false);
  assert.equal(blocksProductionFirebase('/futbol-colegiales/', PRODUCTION_PROJECT_ID), false);
  assert.equal(blocksProductionFirebase('/partidos/prueba/', PRODUCTION_PROJECT_ID), true);
  assert.equal(blocksProductionFirebase('/partidos/prueba/', trialConfig.projectId), false);
  assert.equal(blocksProductionFirebase('/partidos/', PRODUCTION_PROJECT_ID), false);
  const storeSource = readFileSync(new URL('../js/store.js', import.meta.url), 'utf8');
  const appSource = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.match(storeSource, /from '\.\.\/config\.js'/);
  assert.match(appSource, /from '\.\.\/config\.js'/);
  assert.equal(storeSource.includes('config.prueba'), false);
  assert.equal(appSource.includes('config.prueba'), false);
  assert.equal(TRIAL_STORAGE_PREFIX, 'prueba:');
});

test('fecha numérica dd/mm/aaaa', () => {
  assert.equal(numericDate('2023-12-12'), '12/12/2023');
  assert.equal(numericDate('2026-10-08'), '08/10/2026');
  assert.equal(numericDate(''), '');
});

test('el día con mayúscula precede a la fecha del partido', () => {
  assert.equal(weekdayDate('2026-11-03'), 'Martes 03/11/2026');
  assert.equal(weekdayDate('2026-11-18'), 'Miércoles 18/11/2026');
  assert.equal(weekdayDate('2026-10-19'), 'Lunes 19/10/2026');
  assert.equal(weekdayDate('2026-10-22'), 'Jueves 22/10/2026');
  assert.equal(weekdayDate('2026-10-23'), 'Viernes 23/10/2026');
  assert.equal(weekdayDate('2026-10-24'), 'Sábado 24/10/2026');
  assert.equal(weekdayDate('2026-11-08'), 'Domingo 08/11/2026');
  assert.equal(weekdayDate(''), '');
  assert.equal(shortWeekday('2026-11-04'), 'Mié');
  assert.equal(shortWeekday('2026-10-19'), 'Lun');
  assert.equal(shortWeekday('2026-10-24'), 'Sáb');
  assert.equal(shortWeekday(''), '');
  assert.equal(dayMonth('2026-11-04'), '04/11');
  assert.equal(dayMonth(''), '');
  assert.equal(matchSwitchLabel('2026-11-04', '20:00', 'C2'), 'Mié 04/11 20hs C2');
  assert.equal(matchSwitchLabel('2026-11-04', '20:00', ''), 'Mié 04/11 20hs');
  assert.equal(matchSwitchLabel('2026-11-08', '19:30', 'C3'), 'Dom 08/11 19:30hs C3');
  assert.equal(matchSwitchLabel('2026-10-22', '21:00', ''), 'Jue 22/10 21hs');
  assert.equal(matchTitleLabel('2026-11-04'), 'Miércoles 04/11');
  assert.equal(matchTitleLabel('2026-11-08'), 'Domingo 08/11');
  assert.equal(matchTitleLabel('2026-10-22'), 'Jueves 22/10');
  assert.equal(matchTitleLabel(''), '');
  assert.equal(compensationWhen('2026-11-03'), 'MARTES 03/11/2026');
});

test('la compensación nombra el día en mayúsculas y la fecha local', () => {
  assert.equal(compensationWhen('2026-10-29'), 'JUEVES 29/10/2026');
  assert.equal(compensationWhen('2026-10-16'), 'VIERNES 16/10/2026');
  assert.equal(compensationWhen('2026-11-23'), 'LUNES 23/11/2026');
  assert.equal(compensationWhen('2026-10-21'), 'MIÉRCOLES 21/10/2026');
  assert.equal(compensationWhen('2026-10-24'), 'SÁBADO 24/10/2026');
  assert.equal(compensationWhen(''), '');
});

test('hora corta de la lista', () => {
  assert.equal(shortHour('20:00'), '20hs');
  assert.equal(shortHour('09:00'), '9hs');
  assert.equal(shortHour('19:30'), '19:30hs');
  assert.equal(shortHour(''), '');
  assert.equal(shortHour('25:00'), '');
});

test('jueves 22/10 21hs', () => assert.deepEqual(dt(p('jueves 22/10 21hs', { now })), ['2026-10-22 21:00']));
test('miércoles 20:00', () => assert.deepEqual(dt(p('Miércoles 20:00', { now })), ['2026-10-21 20:00']));
test('mañana 19 hs', () => assert.deepEqual(dt(p('mañana 19 hs', { now })), ['2026-10-20 19:00']));
test('hoy a las 21', () => assert.deepEqual(dt(p('Hoy a las 21 en cancha 2', { now })), ['2026-10-19 21:00']));
test('pasado mañana 20.30hs', () => assert.deepEqual(dt(p('pasado mañana 20.30hs', { now })), ['2026-10-21 20:30']));
test('sábado 24 de octubre a las 18', () => assert.deepEqual(dt(p('sábado 24 de octubre a las 18', { now })), ['2026-10-24 18:00']));
test('viernes 23 22hs (día del mes sin mes)', () => assert.deepEqual(dt(p('viernes 23 22hs', { now })), ['2026-10-23 22:00']));
test('a las 9 de la noche', () => assert.deepEqual(dt(p('jueves a las 9 de la noche', { now })), ['2026-10-22 21:00']));
test('a las 21 y media', () => assert.deepEqual(dt(p('martes a las 21 y media', { now })), ['2026-10-20 21:30']));
test('varios en un mensaje', () => {
  const t = `Buenas! Partidos de la semana:
- Martes 20/10 21hs
- Jueves 22/10 20 y 21hs
Viernes
22:00 cancha 1`;
  assert.deepEqual(dt(p(t, { now })), ['2026-10-20 21:00', '2026-10-22 20:00', '2026-10-22 21:00', '2026-10-23 22:00']);
});
test('encabezado de WhatsApp como referencia para "mañana"', () => {
  assert.deepEqual(dt(p('[17/10/26, 10:15:02] Martín: mañana 19 hs fútbol', { now })), ['2026-10-18 19:00']);
});
test('no confunde teléfonos con horarios', () => assert.deepEqual(dt(p('jueves 21hs, llamar al 11 1234-5678', { now })), ['2026-10-22 21:00']));
test('día sin horario queda marcado', () => {
  const r = p('el domingo hay partido', { now });
  assert.equal(r.length, 1); assert.equal(r[0].date, '2026-10-25'); assert.equal(r[0].time, ''); assert.ok(r[0].warning);
});
test('día que no coincide genera advertencia', () => {
  const r = p('lunes 22/10 21hs', { now });
  assert.equal(r[0].date, '2026-10-22'); assert.ok(r[0].warning);
});
test('texto sin fechas', () => assert.deepEqual(p('hola, ¿cómo andan?', { now }), []));
test('fecha de enero -> año siguiente', () => assert.deepEqual(dt(p('05/01 21hs', { now })), ['2027-01-05 21:00']));

test('teléfonos argentinos', () => {
  const cases = {
    '11 1234-5678': '5491112345678',
    '1112345678': '5491112345678',
    '011 15 1234-5678': '5491112345678',
    '15 1234-5678': '5491112345678',
    '1234-5678': '5491112345678',
    '+54 9 11 1234-5678': '5491112345678',
    '+54 11 1234 5678': '5491112345678',
    '5491112345678': '5491112345678',
    '0351 15 123-4567': '5493511234567',
    '(0221) 412-3456': '5492214123456',
  };
  for (const [inp, out] of Object.entries(cases)) assert.equal(normalizePhone(inp).wa, out, inp);
  assert.equal(normalizePhone('123').ok, false);
  assert.equal(normalizePhone('+34 612 345 678').wa, '34612345678');
  assert.equal(normalizePhone('11 1234-5678').display, '+54 9 11 1234-5678');
});

test('WhatsApp: siempre wa.me, sin package', () => {
  assert.equal(waLink('5491112345678', 'Hola'), 'https://wa.me/5491112345678?text=Hola');
  assert.equal(waSendUrl({ phone: '5491112345678', text: 'Hola', choice: 'business', android: true }), 'https://wa.me/5491112345678?text=Hola');
  assert.equal(waSendUrl({ phone: '5491112345678', text: 'Hola Juan', choice: 'whatsapp', android: true }), 'https://wa.me/5491112345678?text=Hola%20Juan');
  assert.equal(waSendUrl({ text: 'Lista', choice: 'ask', android: true }), 'https://wa.me/?text=Lista');
  const url = waSendUrl({ phone: '5491112345678', text: 'Hola', choice: 'business', android: true });
  assert.equal(url.includes('package='), false);
  assert.equal(url.startsWith('intent://'), false);
});

test('un pago partido se escribe de a un jugador y el error nombra el documento', async () => {
  const seen = [];
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const pending = writePaymentsInOrder([{ id: 'host' }, { id: 'guest' }], async (entry) => {
    seen.push('start:' + entry.id);
    if (entry.id === 'host') await gate;
    seen.push('end:' + entry.id);
    if (entry.id === 'guest') throw Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' });
  });
  assert.deepEqual(seen, ['start:host']);
  release();
  await assert.rejects(pending, (error) => {
    assert.equal(error.playerId, 'guest');
    assert.equal(error.paymentWrite, true);
    assert.equal(error.code, 'permission-denied');
    assert.equal(paymentFailureText(error, error.playerId), 'No se pudo guardar el pago en players/guest (permission-denied).');
    assert.equal(/volver a publicar firestore\.rules/i.test(paymentFailureText(error, error.playerId)), false);
    return true;
  });
  assert.deepEqual(seen, ['start:host', 'end:host', 'start:guest', 'end:guest']);
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  const store = readFileSync(new URL('../js/store.js', import.meta.url), 'utf8');
  assert.equal(app.includes('Promise.all(jobs)'), false);
  assert.match(app, /Pago dividido/);
  assert.match(app, /writePaymentsInOrder\(entries, \(entry\) => app\.store\.setPayment/);
  assert.match(store, /async _writePayment\(id, patch\)/);
  assert.equal(paymentFailureText(Object.assign(new Error('Poné un monto.'), { code: 'invalid-payment' })), 'Poné un monto.');
});

test('renombrar un invitado de la promo no toca al invitado de otro anfitrión', async () => {
  const phone = (hex) => hex.repeat(32);
  const vinicio = { id: 'v1', name: 'Vinicio', phoneKey: phone('ab'), hasPhone: true, matchId: 'a' };
  const vinicio2 = { id: 'v2', name: 'Vinicio', phoneKey: phone('ab'), hasPhone: true, matchId: 'b' };
  const ernesto = { id: 'e1', name: 'Ernesto', phoneKey: phone('cd'), hasPhone: true, matchId: 'a' };
  const ernesto2 = { id: 'e2', name: 'Ernesto', phoneKey: phone('cd'), hasPhone: true, matchId: 'b' };
  const guestA = { id: 'g1', name: 'Invitado 1', invitedBy: 'v1', matchId: 'a', guestAuto: true };
  const guestB = { id: 'g2', name: 'Invitado 1', invitedBy: 'v2', matchId: 'b', guestAuto: true };
  const otherA = { id: 'o1', name: 'Invitado 1', invitedBy: 'e1', matchId: 'a', guestAuto: true };
  const otherB = { id: 'o2', name: 'Invitado 1', invitedBy: 'e2', matchId: 'b', guestAuto: true };
  const alone = { id: 'g3', name: 'Invitado 1', invitedBy: 'v1', matchId: 'c', guestAuto: true };
  const players = [vinicio, vinicio2, ernesto, ernesto2, guestA, guestB, otherA, otherB, alone];
  const matches = [
    { id: 'a', date: '2026-10-30', time: '19:00' },
    { id: 'b', date: '2026-10-30', time: '21:00' },
    { id: 'c', date: '2026-10-31', time: '19:00' },
  ];
  const targets = sameDayPromoGuestRenames({ player: guestA, newName: 'Pedro', players, matches });
  assert.deepEqual(targets.map((row) => row.id), ['g2']);
  assert.equal(sameDayPromoGuestRenames({ player: otherA, newName: 'Pedro', players, matches }).some((row) => row.id === 'g2'), false);
  assert.deepEqual(sameDayPromoGuestRenames({ player: otherA, newName: 'Luis', players, matches }).map((row) => row.id), ['o2']);
  assert.equal(sameDayPromoGuestRenames({ player: alone, newName: 'Pedro', players, matches }).length, 0);
  assert.equal(promoForPlayer({ player: { ...guestA, name: 'Pedro' }, players: players.map((row) => (row.id === 'g1' || row.id === 'g2' ? { ...row, name: 'Pedro' } : row)), matches, prices: null }).label, 'Promo 2 partidos por $9.000');
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  const oldKey = personKey(guestA, players);
  const newKey = personKey({ ...guestA, name: 'Pedro' }, players.map((row) => (row.id === 'g1' || row.id === 'g2' ? { ...row, name: 'Pedro' } : row)));
  await store.adjustCredit({ personKey: oldKey, organizerUid: 'gustavo', organizerName: 'Gustavo', name: 'Invitado 1', delta: 800 }, 'Gustavo');
  await store.moveCredit(oldKey, newKey, 'Pedro');
  const credits = JSON.parse(mem.get(store.key)).credits;
  assert.equal(Object.values(credits).some((row) => row.personKey === oldKey), false);
  assert.equal(Object.values(credits).find((row) => row.personKey === newKey).amount, 800);
  const thirdHost = { id: 'v3', name: 'Vinicio', phoneKey: phone('ab'), hasPhone: true, matchId: 'd' };
  const guestC = { id: 'g4', name: 'Invitado 1', invitedBy: 'v3', matchId: 'd', guestAuto: true };
  const waiting = { id: 'g5', name: 'Invitado 1', invitedBy: 'v1', matchId: 'a', guestAuto: true, waiting: true };
  const trio = [vinicio, vinicio2, thirdHost, ernesto, ernesto2, guestA, guestB, guestC, otherA, otherB, waiting];
  const trioMatches = [...matches, { id: 'd', date: '2026-10-30', time: '22:30' }];
  assert.deepEqual(sameDayPromoGuestTwins({ player: guestA, players: trio, matches: trioMatches }).map((row) => row.id).sort(), ['g2', 'g4', 'g5']);
  assert.equal(sameDayPromoGuestTwins({ player: guestA, players: trio, matches: trioMatches }).some((row) => row.id === 'o2'), false);
  assert.deepEqual(sameDayPromoGuestNickPatches({ player: guestA, shortName: 'Pedro', players, matches }).map((row) => row.id), ['g2']);
  assert.equal(sameDayPromoGuestNickPatches({ player: otherA, shortName: 'Pedro', players, matches }).some((row) => row.id === 'g2'), false);
});

test('el apodo del menú se copia a los partidos del día y la promo no baja a precio pleno', async () => {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  store.key = 'f7c-test-promo-guest';
  store.setActor({ uid: 'gustavo', name: 'Gustavo', role: 'admin' });
  const ids = [];
  for (const time of ['19:00', '21:00', '22:30']) {
    ids.push(await store.addMatch({ date: '2026-10-30', time, price: 5000 }, 'Gustavo'));
  }
  const otherDay = await store.addMatch({ date: '2026-10-31', time: '19:00', price: 5000 }, 'Gustavo');
  const load = () => {
    const db = JSON.parse(mem.get(store.key));
    return {
      matches: Object.entries(db.matches).map(([id, row]) => ({ id, ...row })),
      players: Object.entries(db.players).map(([id, row]) => ({ id, ...row })),
    };
  };
  const matchOf = (id) => load().matches.find((row) => row.id === id);
  const hosts = [];
  const guests = [];
  const others = [];
  for (const id of ids) {
    const match = matchOf(id);
    const host = await store.addPlayer(match, { name: 'Vinicio', phone: '11 5555-0101' }, 'Gustavo');
    const other = await store.addPlayer(match, { name: 'Ernesto', phone: '11 5555-0202' }, 'Gustavo');
    hosts.push(host);
    guests.push(await store.addPlayer(match, { name: 'Invitado 1', phone: '', invitedBy: host, invitedByName: 'Vinicio', guestAuto: true }, 'Gustavo'));
    others.push(await store.addPlayer(match, { name: 'Invitado 1', phone: '', invitedBy: other, invitedByName: 'Ernesto', guestAuto: true }, 'Gustavo'));
  }
  const awayMatch = matchOf(otherDay);
  const awayHost = await store.addPlayer(awayMatch, { name: 'Vinicio', phone: '11 5555-0101' }, 'Gustavo');
  const away = await store.addPlayer(awayMatch, { name: 'Invitado 1', phone: '', invitedBy: awayHost, invitedByName: 'Vinicio', guestAuto: true }, 'Gustavo');
  await store.setPlayerShortName(guests[0], 'Pedro Menu');
  let saved = load();
  const nick = (id) => saved.players.find((row) => row.id === id)?.shortName;
  assert.equal(nick(guests[0]), 'Pedro Menu');
  assert.equal(nick(guests[1]), 'Pedro Menu');
  assert.equal(nick(guests[2]), 'Pedro Menu');
  assert.equal(nick(others[0]), undefined);
  assert.equal(nick(away), undefined);
  const owed = (id) => amountOwed(saved.players.find((row) => row.id === id), saved);
  assert.equal(owed(guests[0]), 4000);
  assert.equal(owed(guests[1]), 4000);
  assert.equal(owed(guests[2]), 4000);
  assert.equal(promoForPlayer({ player: saved.players.find((row) => row.id === guests[1]), ...saved, prices: null }).label, 'Promo 3 partidos por $12.000');
  await store.updatePlayer(guests[0], { name: 'Pedro Nombre', guestAuto: false, invitedBy: hosts[0], invitedByName: 'Vinicio' });
  saved = load();
  assert.deepEqual(guests.map((id) => saved.players.find((row) => row.id === id).name), ['Pedro Nombre', 'Pedro Nombre', 'Pedro Nombre']);
  assert.equal(saved.players.find((row) => row.id === others[1]).name, 'Invitado 1');
  assert.equal(amountOwed(saved.players.find((row) => row.id === guests[2]), saved), 4000);
  assert.equal(promoForPlayer({ player: saved.players.find((row) => row.id === guests[0]), ...saved, prices: null }).label, 'Promo 3 partidos por $12.000');
  const rosterId = await store.addRoster({ name: 'Pedro Nombre' }, 'Gustavo');
  await store.updatePlayer(guests[0], { rosterId });
  saved = load();
  assert.deepEqual(guests.map((id) => saved.players.find((row) => row.id === id).rosterId), [rosterId, rosterId, rosterId]);
  assert.equal(saved.players.find((row) => row.id === others[0]).rosterId, undefined);
  assert.equal(amountOwed(saved.players.find((row) => row.id === guests[1]), saved), 4000);
  await store.setRosterNick(rosterId, 'Ficha');
  saved = load();
  assert.deepEqual(guests.map((id) => saved.players.find((row) => row.id === id).shortName), ['Ficha', 'Ficha', 'Ficha']);
  assert.notEqual(saved.players.find((row) => row.id === others[2]).shortName, 'Ficha');
  await store.updateRoster(rosterId, { name: 'Pedro Perfil' });
  saved = load();
  assert.deepEqual(guests.map((id) => saved.players.find((row) => row.id === id).name), ['Pedro Perfil', 'Pedro Perfil', 'Pedro Perfil']);
  assert.equal(saved.players.find((row) => row.id === others[2]).name, 'Invitado 1');
  assert.equal(promoForPlayer({ player: saved.players.find((row) => row.id === guests[2]), ...saved, prices: null }).label, 'Promo 3 partidos por $12.000');
  assert.equal(amountOwed(saved.players.find((row) => row.id === guests[0]), saved), 4000);
});

test('el pendiente del anfitrión y sus invitados es un solo lote', () => {
  const pending = (id) => ({
    id,
    paid: false,
    split: true,
    cash: 0,
    transfer: 0,
    pendingTransfer: 5000,
    pendingTo: 'Gustavo',
    fromCredit: 0,
  });
  const host = pending('h');
  const guests = [pending('g1'), pending('g2')];
  const before = (id) => ({ ...payBatchSnapshot({ id }), playerId: id });
  const batch = {
    at: 10,
    payments: [host, ...guests].map((player) => ({
      playerId: player.id,
      before: before(player.id),
      after: payBatchSnapshot(player),
    })),
    credits: [],
  };
  const players = [host, ...guests];
  assert.equal(findPlayerPayBatch([batch], host), batch);
  assert.equal(payBatchAddedPending(batch).length, 3);
  const peers = payBatchPendingPeers(players, batch);
  assert.deepEqual(peers.map((row) => row.player.id), ['h', 'g1', 'g2']);
  const received = peers.map((row) => receivePendingTransfer(row.player, 'Gustavo', 20));
  assert.equal(received.every((row) => row.ok && row.patch.pendingTransfer == null && row.patch.transfer === 5000), true);
  const hostPaid = { ...host, ...received[0].patch };
  const left = payBatchPendingPeers([hostPaid, ...guests], batch);
  assert.deepEqual(left.map((row) => row.player.id), ['g1', 'g2']);
  assert.equal(findPlayerPayBatch([batch], guests[0]), batch);
  assert.equal(revertPayBatch([hostPaid, ...guests], batch).ok, false);
  const cleared = paymentWithoutShare(guests[0], { kind: 'pending', amount: 5000, name: 'Gustavo' });
  assert.equal(cleared.pendingTransfer, undefined);
  assert.equal(cleared.paid, false);
});

test('anular un guardado deshace todos los partidos y el saldo de ese pago', () => {
  const empty = payBatchSnapshot({ id: 'a' });
  const paidA = payBatchSnapshot({ id: 'a', paid: true, cash: 0, transfer: 5000, transferTo: 'Gustavo', fromCredit: 0, pendingTransfer: 0 });
  const paidB = payBatchSnapshot({ id: 'b', paid: true, cash: 0, transfer: 4000, transferTo: 'Gustavo', fromCredit: 0, pendingTransfer: 0 });
  const batch = {
    payments: [
      { playerId: 'a', before: { ...empty, playerId: 'a' }, after: paidA },
      { playerId: 'b', before: { ...empty, playerId: 'b' }, after: paidB },
    ],
    credits: [{ personKey: 'p:1', organizerUid: 'g', organizerName: 'Gustavo', name: 'Ana', delta: 1000 }],
  };
  const players = [
    { id: 'a', paid: true, cash: 0, transfer: 5000, transferTo: 'Gustavo', fromCredit: 0, pendingTransfer: 0 },
    { id: 'b', paid: true, cash: 0, transfer: 4000, transferTo: 'Gustavo', fromCredit: 0, pendingTransfer: 0 },
  ];
  const plan = revertPayBatch(players, batch);
  assert.equal(plan.ok, true);
  assert.equal(plan.payments.length, 2);
  assert.equal(plan.payments[0].input.paid, false);
  assert.equal(plan.payments[1].input.paid, false);
  assert.equal(plan.credits[0].delta, -1000);
  const changed = revertPayBatch([
    { id: 'a', paid: true, cash: 0, transfer: 1000, transferTo: 'Gustavo', fromCredit: 0, pendingTransfer: 0 },
    players[1],
  ], batch);
  assert.equal(changed.ok, false);
});

test('anular una parte deja el resto y devuelve el saldo de más o el crédito usado', () => {
  const transfer = { paid: true, cash: 0, transfer: 8000, transferTo: 'Gustavo', fromCredit: 0 };
  const cleared = paymentWithoutShare(transfer, { kind: 'transfer', amount: 8000, name: 'Gustavo' });
  assert.equal(cleared.paid, false);
  assert.deepEqual(annulCreditDeltas(transfer, { kind: 'transfer', amount: 8000, name: 'Gustavo' }, 5000), [{ name: 'Gustavo', delta: -3000 }]);
  const mixed = { paid: true, cash: 5000, cashTo: 'Gustavo', transfer: 3000, transferTo: 'Gustavo', fromCredit: 0 };
  const left = paymentWithoutShare(mixed, { kind: 'transfer', amount: 3000, name: 'Gustavo' });
  assert.equal(left.cash, 5000);
  assert.equal(left.transfer, 0);
  assert.equal(left.paid, true);
  const credit = { paid: true, cash: 0, transfer: 0, fromCredit: 2000, creditTo: 'Gustavo' };
  assert.deepEqual(annulCreditDeltas(credit, { kind: 'credit', amount: 2000, name: 'Gustavo' }, 5000), [{ name: 'Gustavo', delta: 2000 }]);
  const over = { paid: true, cash: 3000, cashTo: 'Gustavo', transfer: 0, fromCredit: 4000, creditTo: 'Gustavo' };
  assert.deepEqual(annulCreditDeltas(over, { kind: 'credit', amount: 4000, name: 'Gustavo' }, 5000), [{ name: 'Gustavo', delta: 2000 }]);
});

test('lo que sobra de un pago dividido queda como saldo de quien paga', () => {
  const one = splitLeftoverCredit({ playerName: 'Juan', cashLeft: 10000, cashTo: 'Gustavo', transferLeft: 0, transferTo: 'Martín' });
  assert.equal(one.length, 1);
  assert.equal(one[0].amount, 10000);
  assert.equal(one[0].name, 'Gustavo');
  assert.equal(one[0].text, 'Sobra $10.000: queda como saldo a favor de Juan con Gustavo.');
  const both = splitLeftoverCredit({ playerName: 'Juan', cashLeft: 3000, cashTo: 'Gustavo', transferLeft: 2000, transferTo: 'Martín' });
  assert.deepEqual(both.map((item) => item.name), ['Gustavo', 'Martín']);
  const same = splitLeftoverCredit({ playerName: 'Ana', cashLeft: 1000, cashTo: 'Gustavo', transferLeft: 500, transferTo: 'gustavo' });
  assert.equal(same.length, 1);
  assert.equal(same[0].amount, 1500);
  assert.equal(splitLeftoverCredit({ playerName: 'Ana', cashLeft: 0, transferLeft: 0 }).length, 0);
});

test('un pago de deudas viejas cancela primero el partido más viejo', () => {
  const debts = [
    { id: 'viejo', label: '01/10 21:00', owed: 5000 },
    { id: 'medio', label: '08/10 21:00', owed: 5000 },
    { id: 'nuevo', label: '15/10 21:00', owed: 5000 },
  ];
  const plan = settleOldestDebts({ cash: 8000, transfer: 4000, debts });
  assert.deepEqual(plan.rows.map((row) => [row.id, row.applied, row.cash, row.transfer]), [
    ['viejo', 5000, 5000, 0],
    ['medio', 5000, 3000, 2000],
    ['nuevo', 2000, 0, 2000],
  ]);
  assert.equal(plan.left, 0);
  assert.equal(settlementSummary(plan.rows), 'Se aplicó $5.000 a 01/10 21:00, $5.000 a 08/10 21:00 y $2.000 a 15/10 21:00');
  const short = settleOldestDebts({ cash: 3000, debts });
  assert.deepEqual(short.rows.map((row) => row.id), ['viejo']);
  assert.equal(short.rows[0].applied, 3000);
});

test('el pago se reparte hasta lo que debe cada uno', () => {
  assert.deepEqual(allocateAcrossDebts(12000, [5000, 5000, 5000]), { parts: [5000, 5000, 2000], left: 0 });
  assert.deepEqual(allocateAcrossDebts(4000, [5000, 5000, 5000]), { parts: [4000, 0, 0], left: 0 });
  assert.deepEqual(allocateAcrossDebts(16000, [4500, 4500]), { parts: [4500, 4500], left: 7000 });
  assert.deepEqual(allocateAcrossDebts(3000, [0, 5000]), { parts: [0, 3000], left: 0 });
});

test('montos en pesos', () => {
  assert.equal(parseAmount('5000').amount, 5000);
  assert.equal(parseAmount('5.000').amount, 5000);
  assert.equal(parseAmount('$5.000').amount, 5000);
  assert.equal(parseAmount('45.000').amount, 45000);
  assert.equal(parseAmount('5.000,50').amount, 5000.5);
  assert.equal(parseAmount('5000,5').amount, 5000.5);
  assert.equal(parseAmount('5000.50').amount, 5000.5);
  assert.equal(parseAmount('').ok, false);
  assert.equal(parseAmount('abc').ok, false);
  assert.equal(parseAmount('-5').ok, false);
  assert.equal(formatARS(5000), '$5.000');
  assert.equal(formatARS(45000), '$45.000');
  assert.equal(formatARS(5000.5), '$5.000,50');
  assert.equal(formatARS(0), '$0');
});

test('texto de pago y total del partido', () => {
  const juan = { name: 'Juan', paid: true, amount: 5000, method: 'transferencia' };
  const pedro = { name: 'Pedro', paid: false, amount: null, method: null };
  const nico = { name: 'Nico' };
  assert.equal(paymentStatusText(juan), 'Pagó $5.000 · Transferencia');
  assert.equal(paymentStatusText({ paid: true, amount: 5000, method: 'transferencia', receivedBy: 'Martín' }), 'Pagó $5.000 · Transferencia · cobró Martín');
  assert.equal(paymentStatusText({ paid: true, amount: 5000, method: 'efectivo' }), 'Pagó $5.000 · Efectivo');
  assert.equal(paymentStatusText(pedro), 'No pagó');
  assert.equal(paymentStatusText(nico), '');
  assert.equal(collectedLine([nico]), '');
  assert.equal(collectedLine([juan, pedro, nico]), 'Recaudado: $5.000 · 1/3 pagaron');
  assert.equal(collectedLine([{ freePlay: true, paid: true, name: 'Libre' }, juan]), 'Recaudado: $5.000 · 1/1 pagaron · 1 juega gratis');
  assert.equal(paymentStatusText({ freePlay: true, paid: true, amount: 5000 }), 'Juega gratis');
  assert.deepEqual(paymentParts({ freePlay: true, paid: true, cash: 5000 }), { cash: 0, transfer: 0, pending: 0, credit: 0, received: 0, split: false });
  const gratis = paymentRecord({ freePlay: true, paid: true, split: true }, 'Gustavo', 10);
  assert.equal(gratis.ok, true);
  assert.equal(gratis.patch.freePlay, true);
  assert.equal(gratis.patch.paid, true);
  assert.equal(gratis.patch.amount, null);
  assert.equal(gratis.patch.cash, null);
  const many = Array.from({ length: 14 }, (_, i) => (i < 9 ? { paid: true, amount: 5000, method: 'efectivo' } : { name: 'x' }));
  assert.equal(collectedLine(many), 'Recaudado: $45.000 · 9/14 pagaron');
});

test('paymentRecord arma los campos del jugador', () => {
  const now = 1_700_000_000_000;
  const ok = paymentRecord({ paid: true, amount: 5000, method: 'transferencia' }, 'Martín', now);
  assert.deepEqual(ok.patch, {
    paid: true, amount: 5000, method: 'transferencia', receivedBy: null, paidUpdatedBy: 'Martín', paidUpdatedAt: now,
  });
  const cobro = paymentRecord({ paid: true, amount: 5000, method: 'efectivo', receivedBy: ' Martín ' }, 'Gustavo', now);
  assert.equal(cobro.patch.receivedBy, 'Martín');
  assert.equal(paymentRecord({ paid: true, amount: 5000, method: 'efectivo', receivedBy: 'x'.repeat(41) }, 'Gustavo').ok, false);
  const no = paymentRecord({ paid: false }, 'Gustavo', now);
  assert.equal(no.patch.paid, false);
  assert.equal(no.patch.amount, null);
  assert.equal(no.patch.method, null);
  assert.equal(no.patch.receivedBy, null);
  assert.equal(no.patch.paidUpdatedBy, 'Gustavo');
  assert.equal(paymentRecord({ paid: true, amount: 5000 }, 'Gustavo').ok, false);
  assert.equal(paymentRecord({ paid: true, amount: -1, method: 'efectivo' }, 'Gustavo').ok, false);
  assert.equal(paymentRecord({}, 'Gustavo').ok, false);
});

test('pago partido y transfiere después no entran en lo cobrado hasta marcarlo', () => {
  const now = 1_700_000_000_000;
  const both = paymentRecord({ paid: true, cash: 2000, transfer: 3000, pendingTransfer: 1500, receivedBy: 'Martín' }, 'Gustavo', now);
  assert.equal(both.ok, true);
  assert.equal(both.patch.paid, true);
  assert.equal(both.patch.amount, 5000);
  assert.equal(both.patch.method, null);
  assert.equal(both.patch.cash, 2000);
  assert.equal(both.patch.transfer, 3000);
  assert.equal(both.patch.pendingTransfer, 1500);
  assert.equal(both.patch.receivedBy, 'Martín');
  assert.equal(paymentStatusText(both.patch), 'Pagó $5.000 · Efectivo $2.000 · Transferencia $3.000 · cobró Martín · Transfiere después $1.500');
  assert.equal(pendingStatusText(both.patch), 'Transfiere después $1.500');
  const onlyTransfer = paymentRecord({ paid: true, cash: 0, transfer: 5000, pendingTransfer: 0 }, 'Martín', now);
  assert.equal(onlyTransfer.patch.method, 'transferencia');
  assert.equal(onlyTransfer.patch.amount, 5000);
  assert.equal(onlyTransfer.patch.paid, true);
  assert.equal(onlyTransfer.patch.pendingTransfer, null);
  assert.equal(paymentStatusText(onlyTransfer.patch), 'Pagó $5.000 · Transferencia');
  const onlyPending = paymentRecord({ paid: true, cash: 0, transfer: 0, pendingTransfer: 800 }, 'Gustavo', now);
  assert.equal(onlyPending.patch.paid, false);
  assert.equal(onlyPending.patch.amount, null);
  assert.equal(onlyPending.patch.method, null);
  assert.equal(paymentStatusText(onlyPending.patch), 'Transfiere después $800');
  assert.equal(paymentStatusText({ paid: false, cash: null, transfer: null, pendingTransfer: null }), 'No pagó');
  const legacy = { paid: true, amount: 4500, method: 'efectivo' };
  assert.deepEqual(paymentParts(legacy), { cash: 4500, transfer: 0, pending: 0, credit: 0, received: 4500, split: false });
  assert.equal(paymentStatusText(legacy), 'Pagó $4.500 · Efectivo');
  const list = [both.patch, onlyPending.patch, { name: 'Nico' }];
  assert.equal(collectedLine(list), 'Recaudado: $5.000 · 1/3 pagaron · Transfiere después: $2.300');
  const received = receivePendingTransfer(onlyPending.patch, 'Martín', now + 5);
  assert.equal(received.ok, true);
  assert.equal(received.patch.paid, true);
  assert.equal(received.patch.amount, 800);
  assert.equal(received.patch.method, 'transferencia');
  assert.equal(received.patch.transfer, 800);
  assert.equal(received.patch.pendingTransfer, null);
  assert.equal(received.patch.transferReceivedAt, now + 5);
  assert.equal(received.patch.transferReceivedBy, 'Martín');
  assert.equal(received.patch.transferTo, 'Gustavo');
  assert.equal(received.patch.receivedBy, 'Gustavo');
  assert.equal(paymentStatusText(received.patch), 'Pagó $800 · Transferencia · cobró Gustavo');
  const kept = receivePendingTransfer({ ...both.patch }, 'Lucía', now + 9);
  assert.equal(kept.patch.cash, 2000);
  assert.equal(kept.patch.cashTo, 'Martín');
  assert.equal(kept.patch.transfer, 4500);
  assert.equal(kept.patch.amount, 6500);
  assert.equal(kept.patch.receivedBy, null);
  assert.deepEqual(kept.patch.transferParts, [{ to: 'Martín', amount: 3000 }, { to: 'Gustavo', amount: 1500 }]);
  assert.equal(kept.patch.transferReceivedBy, 'Lucía');
  assert.equal(paymentRecord({ paid: true, cash: -1, transfer: 0, pendingTransfer: 0 }, 'Gustavo').ok, false);
  assert.equal(paymentRecord({ paid: true, cash: 0, transfer: 0, pendingTransfer: 0 }, 'Gustavo').error, 'Poné un monto.');
  const cleared = paymentRecord({ paid: false, split: true }, 'Gustavo', now);
  assert.equal(cleared.patch.cash, null);
  assert.equal(cleared.patch.pendingTransfer, null);
  assert.equal(cleared.patch.transferReceivedBy, null);
});

test('lo pendiente no suma en el perfil ni en el total del organizador', () => {
  const players = [
    { phone: '1', name: 'Juan', matchId: 'm', paid: true, amount: 2000, cash: 2000, transfer: 0, pendingTransfer: 1500, method: 'efectivo', receivedBy: 'Martín', paidUpdatedBy: 'Gustavo', addedBy: 'Gustavo' },
    { phone: '1', name: 'Juan', matchId: 'm2', paid: false, amount: null, cash: 0, transfer: 0, pendingTransfer: 500, method: null, receivedBy: null, paidUpdatedBy: 'Gustavo', addedBy: 'Martín' },
  ];
  const matches = [{ id: 'm', date: '2026-10-22' }, { id: 'm2', date: '2026-10-24' }];
  const ledger = paymentLedger({ phone: '1', players, matches });
  assert.equal(ledger.total, 2000);
  assert.equal(ledger.totalText, 'Pagó $2.000');
  const totals = organizerTotals(players);
  assert.equal(totals.find((row) => row.name === 'Martín').collected, 2000);
  assert.equal(totals.find((row) => row.name === 'Gustavo').pending, 2000);
  assert.equal(totals.find((row) => row.name === 'Martín').pending, 0);
  const pending = pendingTransfers({ players, organizer: 'Gustavo' });
  assert.equal(pending.total, 2000);
  assert.equal(pending.rows[0].name, 'Juan');
  assert.equal(pendingTransfers({ players, organizer: 'Martín' }).total, 0);
  const summary = paymentsSummary({ players, roster: [] });
  assert.equal(summary[0].paidTotal, 2000);
  assert.equal(summary[0].pending, 2000);
  const mine = mineSummary(players, 'Gustavo');
  assert.equal(mine.amount, 0);
  assert.equal(mine.pending, 2000);
  assert.match(mine.text, /por transferir \$2\.000/);
  assert.equal(playerRecord({ phone: '1', players, matches }).paidTotal, 2000);
});

test('anotar desde el perfil: ya anotado, libre y completo a la espera', () => {
  const now = Date.parse('2026-10-19T13:00:00-03:00');
  const matches = [
    { id: 'past', date: '2026-10-15', time: '21:00' },
    { id: 'jue', date: '2026-10-22', time: '21:00', capacity: 2 },
    { id: 'sab', date: '2026-10-24', time: '18:00', capacity: 14 },
    { id: 'full', date: '2026-10-26', time: '21:00', capacity: 1 },
  ];
  const upcoming = upcomingMatches(matches, now).map((match) => match.id);
  assert.deepEqual(upcoming, ['jue', 'sab', 'full']);
  const players = [
    { id: 'j', matchId: 'jue', phone: '5491112345678', waiting: false },
    { id: 'w', matchId: 'sab', phone: '5491112345678', waiting: true },
    { id: 'a', matchId: 'full', phone: '5491100000000', waiting: false },
  ];
  const jue = matchSignupState({ phone: '5491112345678', match: matches[1], players });
  assert.equal(jue.state, 'anotado');
  assert.equal(jue.existing, true);
  assert.equal(jue.label, 'Anotado');
  assert.equal(jue.playerId, 'j');
  const sab = matchSignupState({ phone: '5491112345678', match: matches[2], players });
  assert.equal(sab.state, 'espera');
  assert.equal(sab.label, 'En espera');
  assert.equal(sab.playerId, 'w');
  const other = matchSignupState({ phone: '5491199999999', match: matches[2], players });
  assert.equal(other.state, 'libre');
  assert.equal(other.willWait, false);
  assert.equal(other.spots, 14);
  assert.match(other.label, /Quedan 14/);
  const full = matchSignupState({ phone: '5491199999999', match: matches[3], players });
  assert.equal(full.state, 'lleno');
  assert.equal(full.willWait, true);
  assert.equal(full.label, 'Completo · va a la espera');
  assert.equal(full.spots, 0);
  const byName = matchSignupState({
    name: 'Juan Pérez',
    match: matches[1],
    players: [{ id: 'j', matchId: 'jue', name: 'Juan Pérez', phone: '5491112345678', waiting: false }],
  });
  assert.equal(byName.existing, true);
  assert.equal(byName.state, 'anotado');
  const otherPhone = matchSignupState({
    name: 'Juan Pérez',
    phone: '5491100001111',
    match: matches[1],
    players: [{ id: 'j', matchId: 'jue', name: 'Juan Pérez', phone: '5491112345678', waiting: false }],
  });
  assert.equal(otherPhone.existing, false);
});

test('el nivel acepta un solo decimal y lo muestra con coma', () => {
  assert.equal(filterLevelTyping('6,85'), '6,8');
  assert.equal(filterLevelTyping('6.84'), '6.8');
  assert.equal(filterLevelTyping('5,45'), '5,4');
  assert.equal(filterLevelTyping('10,55'), '10,5');
  assert.equal(filterLevelTyping('abc'), '');
  assert.deepEqual(parseLevel('6,8'), { ok: true, level: 6.8 });
  assert.deepEqual(parseLevel('6.7'), { ok: true, level: 6.7 });
  assert.equal(parseLevel('6,85').ok, false);
  assert.equal(parseLevel('0,5').ok, false);
  assert.equal(parseLevel('11').ok, false);
  assert.equal(parseLevel('10').level, 10);
  assert.equal(parseLevel('10,0').level, 10);
  assert.equal(storedLevel(6.85), null);
  assert.equal(storedLevel(6.8), 6.8);
  assert.equal(formatLevel(6.8), '6,8');
  assert.equal(formatLevel(8), '8,0');
  assert.equal(formatLevel(6.85), '');
  assert.equal(stepLevel(null, 1), 1);
  assert.equal(stepLevel(6.8, 1), 7.8);
  assert.equal(stepLevel(10, 1), null);
  assert.equal(stepLevel(1, -1), null);
  assert.equal(levelStepSide('', 0), 'integer');
  assert.equal(levelStepSide('6', 0), 'integer');
  assert.equal(levelStepSide('6', 1), 'decimal');
  assert.equal(levelStepSide('10', 1), 'integer');
  assert.equal(levelStepSide('10', 2), 'decimal');
  assert.equal(levelStepSide('6,8', 0), 'integer');
  assert.equal(levelStepSide('6,8', 1), 'integer');
  assert.equal(levelStepSide('6,8', 2), 'decimal');
  assert.equal(levelStepSide('6,8', 3), 'decimal');
  assert.equal(levelStepSide('6.8', 3), 'decimal');
  assert.equal(stepLevel(6.8, 1, 'decimal'), 6.9);
  assert.equal(stepLevel(6.8, -1, 'decimal'), 6.7);
  assert.equal(stepLevel(6.8, 1, 'integer'), 7.8);
  assert.equal(stepLevel(6.8, -1, 'integer'), 5.8);
  assert.equal(stepLevel(9.9, 1, 'decimal'), 10);
  assert.equal(stepLevel(10, 1, 'decimal'), null);
  assert.equal(stepLevel(10, -1, 'decimal'), 9.9);
  assert.equal(stepLevel(1, -1, 'decimal'), null);
  assert.equal(stepLevel(1.2, -1, 'integer'), null);
  assert.equal(stepLevel(1.2, -1, 'decimal'), 1.1);
  assert.equal(stepLevel(stepLevel(6.8, 1, 'decimal'), 1, 'decimal'), 7);
  assert.equal(stepLevel(stepLevel(6.8, 1, 'integer'), 1, 'integer'), 8.8);
  assert.equal(levelCaretAfterStep('6,8', 3, '6,9'), 3);
  assert.equal(levelCaretAfterStep('6,8', 0, '7,8'), 0);
  assert.equal(levelCaretAfterStep('6,8', 1, '7,8'), 1);
  assert.equal(levelCaretAfterStep('10,0', 2, '9,0'), 1);
  assert.equal(levelCaretAfterStep('6', 1, '6,1'), 3);
  assert.equal(levelStepSide('9,0', levelCaretAfterStep('10,0', 2, '9,0')), 'integer');
  assert.equal(levelStepSide('6,9', levelCaretAfterStep('6,8', 3, '6,9')), 'decimal');
});

test('no se anota dos veces y Amigo N es de quien invita', () => {
  const mates = [
    { id: 'juan', name: 'Juan Pérez', phone: '5491112345678', rosterId: 'r-juan' },
    { id: 'nico', name: 'Nico', phone: '5491187654321', rosterId: 'r-nico' },
    { id: 'a1', name: 'Amigo 1', invitedBy: 'juan', invitedByName: 'Juan Pérez' },
  ];
  assert.equal(alreadyInMatch(mates, { name: 'juan perez' })?.id, 'juan');
  assert.equal(alreadyInMatch(mates, { name: 'Juan Pérez', phone: '5491199990000' }), null);
  assert.equal(alreadyInMatch(mates, { name: 'Nico', phone: '5491187654321', rosterId: 'r-nico' })?.id, 'nico');
  // Un teléfono es una sola persona: otra ficha con el número de Juan no entra.
  assert.equal(alreadyInMatch(mates, { name: 'Otra', phone: '5491112345678', rosterId: 'r-otra' })?.id, 'juan');
  assert.equal(alreadyInMatch(mates, { name: 'Otra', phone: '5491112345678', rosterId: 'r-otra' }, { roster: false })?.id, 'juan');
  assert.equal(alreadyInMatch(mates, { name: 'Otra', phone: '5491100001111', rosterId: 'r-otra' }), null);
  assert.equal(alreadyInMatch(mates, { name: 'Amigo 1', guestAuto: true, invitedBy: 'nuevo' }), null);
  assert.equal(alreadyInMatch(mates, { name: 'Amigo 1' })?.id, 'a1');
  assert.equal(alreadyInMatch(mates, { name: 'Pedro', phone: '5491155550181' }, { exceptId: 'a1' }), null);
  assert.equal(alreadyInMatch(mates, { name: 'Juan Pérez' }, { exceptId: 'a1' })?.id, 'juan');
  assert.deepEqual(resolveFriendNames([''], ['Pedro', 'Amigo 2']), [{ name: 'Invitado 3', guestAuto: true }]);
  assert.deepEqual(resolveFriendNames(['', '', ''], []), [
    { name: 'Invitado 1', guestAuto: true },
    { name: 'Invitado 2', guestAuto: true },
    { name: 'Invitado 3', guestAuto: true },
  ]);
  assert.equal(isAutoGuestName('Amigo 2'), true);
  assert.equal(isAutoGuestName('Invitado 1'), true);
  assert.equal(isAutoGuestName('Pedro'), false);
  assert.deepEqual(resolveFriendNames(['Pedro', '', ''], ['Amigo 1']), [
    { name: 'Pedro', guestAuto: false },
    { name: 'Invitado 2', guestAuto: true },
    { name: 'Invitado 3', guestAuto: true },
  ]);
  assert.equal(firstDuplicate(mates, [{ name: 'Pedro' }, { name: 'pedro' }])?.person.name, 'pedro');
  assert.deepEqual(placeGroup({ mainCount: 9, capacity: 10, count: 3 }), { main: 1, wait: 2, spots: 1 });
  assert.equal(waitWarning(1, 2), 'Queda 1 lugar: 2 van a quedar en lista de espera');
  assert.equal(waitWarning(0, 1), 'Quedan 0 lugares: 1 va a quedar en lista de espera');
  assert.equal(waitWarning(4, 0), '');
  const grouped = groupByInviter([
    { id: 'juan', createdAt: 1 },
    { id: 'despues', createdAt: 2 },
    { id: 'a1', invitedBy: 'juan', createdAt: 3 },
  ]);
  assert.deepEqual(grouped.map((player) => player.id), ['juan', 'a1', 'despues']);
  const nested = [
    { id: 'juan', name: 'Juan' },
    { id: 'otro', name: 'Otro' },
    { id: 'b', name: 'Invitado 1', invitedBy: 'juan' },
    { id: 'c', name: 'Nieto', invitedBy: 'b' },
  ];
  assert.deepEqual(groupByInviter(nested).map((player) => player.id), ['juan', 'b', 'c', 'otro']);
  const byId = new Map(nested.map((player) => [player.id, player]));
  assert.equal(rootInviterId(byId.get('c'), byId), 'juan');
  assert.equal(rootInviterId(byId.get('b'), byId), 'juan');
  assert.equal(inviteBlock(nested, 'b'), GUEST_CANNOT_INVITE);
  assert.equal(inviteBlock(nested, 'juan'), '');
  const main = groupByInviter(
    [{ id: 'juan', name: 'Juan' }, { id: 'c', name: 'Nieto', invitedBy: 'b' }],
    [{ id: 'juan', name: 'Juan' }, { id: 'b', name: 'Invitado 1', invitedBy: 'juan', waiting: true }, { id: 'c', name: 'Nieto', invitedBy: 'b' }],
  );
  assert.deepEqual(main.map((player) => player.id), ['juan', 'c']);
  const cycle = groupByInviter([
    { id: 'a', invitedBy: 'b' },
    { id: 'b', invitedBy: 'a' },
  ]);
  assert.deepEqual(cycle.map((player) => player.id), ['a', 'b']);
});

test('el partido rechaza al mismo jugador y guarda al amigo', async () => {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  const mid = await store.addMatch({ date: '2026-10-25', time: '19:00', capacity: 10 }, 'Gustavo');
  const match = { id: mid, date: '2026-10-25', capacity: 10 };
  const juan = await store.addPlayer(match, { name: 'Juan Pérez', phone: '' }, 'Gustavo');
  await assert.rejects(() => store.addPlayer(match, { name: 'juan pérez' }, 'Gustavo'), (error) => error.code === 'already-in-match');
  const amigo = await store.addPlayer(match, { name: 'Amigo 1', invitedBy: juan, invitedByName: 'Juan Pérez', guestAuto: true }, 'Gustavo');
  const otro = await store.addPlayer(match, { name: 'Amigo 1', invitedBy: 'otro', invitedByName: 'Pedro', guestAuto: true }, 'Gustavo', { waiting: true });
  await store.setPayment(amigo, { paid: true, amount: 5000, method: 'efectivo' }, 'Gustavo');
  const db = JSON.parse(mem.get('f7c-demo-db'));
  assert.equal(Object.values(db.players).filter((player) => player.matchId === mid && player.name === 'Juan Pérez').length, 1);
  assert.equal(db.players[amigo].invitedBy, juan);
  assert.equal(db.players[amigo].invitedByName, 'Juan Pérez');
  assert.equal(db.players[amigo].paid, true);
  assert.equal(db.players[otro].waiting, true);
  assert.equal(db.players[otro].invitedBy, 'otro');
  await assert.rejects(
    () => store.addPlayer(match, { name: 'Nieto', invitedBy: amigo, invitedByName: 'Amigo 1', guestAuto: true }, 'Gustavo'),
    (error) => error.code === 'guest-cannot-invite' && error.message === GUEST_CANNOT_INVITE,
  );
  const raw = JSON.parse(mem.get('f7c-demo-db'));
  raw.players.nieto = {
    ...raw.players[amigo],
    name: 'Nieto',
    invitedBy: amigo,
    invitedByName: 'Amigo 1',
    guestAuto: true,
    confirmToken: 'tok-nieto',
  };
  delete raw.players.nieto.shortCode;
  mem.set('f7c-demo-db', JSON.stringify(raw));
  store.setActor({ uid: 'gustavo', name: 'Gustavo' });
  await store.updatePlayer('nieto', { name: 'Nieto Real', invitedBy: amigo, invitedByName: 'Amigo 1', guestAuto: true });
  const kept = JSON.parse(mem.get('f7c-demo-db'));
  assert.equal(kept.players.nieto.name, 'Nieto Real');
  assert.equal(kept.players.nieto.invitedBy, amigo);
});

test('editar un amigo guarda nombre y WhatsApp sin soltar a quien invita', async () => {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  store.key = 'f7c-test-edit-friend';
  const gustavo = { uid: 'gustavo', name: 'Gustavo' };
  store.setActor(gustavo);
  const mid = await store.addMatch({ date: '2026-10-25', time: '19:00', capacity: 10 }, 'Gustavo');
  const match = { id: mid, date: '2026-10-25', capacity: 10 };
  const juan = await store.addPlayer(match, { name: 'Juan Pérez', phone: '' }, 'Gustavo');
  const amigo = await store.addPlayer(match, { name: 'Amigo 1', invitedBy: juan, invitedByName: 'Juan Pérez', guestAuto: true }, 'Gustavo');
  const sigue = await store.addPlayer(match, { name: 'Amigo 2', invitedBy: juan, invitedByName: 'Juan Pérez', guestAuto: true }, 'Gustavo');
  await store.updatePlayer(juan, { name: 'Juan P.' });
  await store.updatePlayer(amigo, {
    name: 'Pedro',
    phone: '5491155550181',
    phoneShared: false,
    invitedBy: juan,
    invitedByName: 'Juan P.',
    guestAuto: false,
  });
  const db = JSON.parse(mem.get('f7c-test-edit-friend'));
  assert.equal(db.players[amigo].name, 'Pedro');
  assert.equal(db.players[amigo].invitedBy, juan);
  assert.equal(db.players[amigo].invitedByName, 'Juan P.');
  assert.equal(db.players[amigo].guestAuto, false);
  assert.equal(db.players[amigo].addedBy, 'Gustavo');
  assert.equal(db.players[amigo].addedByUid, 'gustavo');
  assert.equal(db.contacts.players[amigo].visibleToAll, false);
  assert.equal(db.contacts.players[amigo].ownerUid, 'gustavo');
  assert.equal(db.contacts.players[amigo].phone, '5491155550181');
  assert.equal(db.players[sigue].name, 'Amigo 2');
  assert.equal(db.players[sigue].guestAuto, true);
  // v266: el mismo nombre, sin ficha ni WhatsApp, no choca contra el partido.
  // El mismo número sí.
  await assert.rejects(
    () => store.updatePlayer(sigue, { name: 'Otro', phone: '5491155550181', guestAuto: false, invitedBy: juan, invitedByName: 'Juan P.' }),
    (error) => error.code === 'already-in-match',
  );
  store.setActor({ uid: 'martin', name: 'Martín' });
  await assert.rejects(() => store.updatePlayer(amigo, { name: 'Otro', phone: '5491155550181' }), /Solo lo puede editar/);
  const after = JSON.parse(mem.get('f7c-test-edit-friend'));
  assert.equal(after.players[amigo].name, 'Pedro');
  assert.equal(after.players[sigue].name, 'Amigo 2');
});

test('renombrar en Jugadores cambia el partido y no reescribe al otro invitado', async () => {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  store.key = 'f7c-test-roster-rename';
  const gustavo = { uid: 'gustavo', name: 'Gustavo' };
  const martin = { uid: 'martin', name: 'Martín' };
  store.setActor(gustavo);
  const mid = await store.addMatch({ date: '2026-10-25', time: '19:00', capacity: 10 }, 'Gustavo');
  const match = { id: mid, date: '2026-10-25', capacity: 10 };
  const juan = await store.addPlayer(match, { name: 'Juan Pérez', phone: '' }, 'Gustavo');
  const rosterId = await store.addRoster({ name: 'Amigo 1', phone: '' }, 'Gustavo');
  const amigo = await store.addPlayer(match, { name: 'Amigo 1', rosterId, invitedBy: juan, invitedByName: 'Juan Pérez', guestAuto: true }, 'Gustavo');
  const sigue = await store.addPlayer(match, { name: 'Amigo 2', invitedBy: juan, invitedByName: 'Juan Pérez', guestAuto: true }, 'Gustavo');
  store.setActor(martin);
  const ajeno = await store.addPlayer(match, { name: 'Amigo 1', invitedBy: juan, invitedByName: 'Juan Pérez', guestAuto: true }, 'Martín');
  store.setActor(gustavo);
  await store.addPlayer(match, { name: 'Pedro Real', phone: '' }, 'Gustavo');
  // v266: al invitado, contra el partido, el nombre solo ya no lo bloquea.
  await store.updateRoster(rosterId, { name: 'Pedro Invitado' });
  const db = JSON.parse(mem.get('f7c-test-roster-rename'));
  assert.equal(db.roster[rosterId].name, 'Pedro Invitado');
  assert.equal(db.players[amigo].name, 'Pedro Invitado');
  assert.equal(db.players[amigo].invitedBy, juan);
  assert.equal(db.players[amigo].guestAuto, false);
  assert.equal(db.players[sigue].name, 'Amigo 2');
  assert.equal(db.players[ajeno].name, 'Amigo 1');
  await store.setPayment(amigo, { paid: true, amount: 1000, method: 'efectivo' }, 'Gustavo');
  await store.updatePlayer(amigo, { waiting: true, waitOrder: 1, rosterAt: null });
  const waited = JSON.parse(mem.get('f7c-test-roster-rename')).players[amigo];
  assert.equal(waited.waiting, true);
  assert.equal(waited.paid, true);
  assert.equal(waited.name, 'Pedro Invitado');
});

test('modo demo guarda el pago en el jugador y lo emite', async () => {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  const mid = await store.addMatch({ date: '2026-10-22', time: '21:00', note: 'Cancha 2' }, 'Gustavo');
  const pid = await store.addPlayer({ id: mid, date: '2026-10-22' }, { name: 'Juan Pérez', phone: '5491112345678' }, 'Gustavo');
  let seen = null;
  store.subscribe((snap) => { seen = snap; });
  await store.setPayment(pid, { paid: true, amount: 5000, method: 'transferencia' }, 'Martín');
  const row = seen.players.find((p) => p.id === pid);
  assert.equal(row.paid, true);
  assert.equal(row.amount, 5000);
  assert.equal(row.method, 'transferencia');
  assert.equal(row.paidUpdatedBy, 'Martín');
  assert.equal(row.receivedBy, null);
  assert.equal(typeof row.paidUpdatedAt, 'number');
  assert.equal(row.name, 'Juan Pérez');
  assert.equal(row.matchId, mid);
  store.setActor({ uid: 'gustavo', name: 'Gustavo' });
  await store.updatePlayer(pid, { name: 'Juan P.' });
  const kept = JSON.parse(mem.get('f7c-demo-db')).players[pid];
  assert.equal(kept.name, 'Juan P.');
  assert.equal(kept.paid, true);
  assert.equal(kept.method, 'transferencia');
  await assert.rejects(() => store.setPayment(pid, { paid: true, amount: 10, method: 'otro' }, 'Gustavo'), /Elegí/);
  assert.equal(JSON.parse(mem.get('f7c-demo-db')).players[pid].method, 'transferencia');
  await store.setPayment(pid, { paid: true, amount: 5000, method: 'transferencia', receivedBy: 'Martín' }, 'Martín');
  assert.equal(JSON.parse(mem.get('f7c-demo-db')).players[pid].receivedBy, 'Martín');
  await store.setPayment(pid, { paid: false }, 'Gustavo');
  const unpaid = JSON.parse(mem.get('f7c-demo-db')).players[pid];
  assert.equal(unpaid.paid, false);
  assert.equal(unpaid.amount, null);
  assert.equal(unpaid.method, null);
  assert.equal(unpaid.receivedBy, null);
  assert.equal(unpaid.paidUpdatedBy, 'Gustavo');
});

test('lista de espera: al final, flechas y subir al primero', async () => {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  store.key = 'f7c-test-wait';
  const mid = await store.addMatch({ date: '2026-10-22', time: '21:00', capacity: 2 }, 'Gustavo');
  const match = { id: mid, date: '2026-10-22', capacity: 2 };
  await store.addPlayer(match, { name: 'Ana', phone: '' }, 'Gustavo');
  const early = await store.addPlayer(match, { name: 'Cero', phone: '' }, 'Martín', { waiting: true });
  await store.addPlayer(match, { name: 'Beto', phone: '' }, 'Gustavo');
  const late = await store.addPlayer(match, { name: 'Dino', phone: '' }, 'Gustavo');
  const db = () => JSON.parse(mem.get('f7c-test-wait'));
  const byName = (n) => Object.values(db().players).find((p) => p.name === n);
  const tokens = Object.values(db().players).map((p) => p.confirmToken);
  assert.equal(tokens.length, 4);
  assert.ok(tokens.every((t) => typeof t === 'string' && /^[A-Za-z0-9_-]{24}$/.test(t)));
  assert.equal(new Set(tokens).size, 4);
  assert.equal(byName('Ana').waiting, false);
  assert.equal(byName('Beto').waiting, false);
  assert.equal(byName('Cero').waiting, true);
  assert.equal(byName('Dino').waiting, true);
  assert.ok(byName('Dino').waitOrder > byName('Cero').waitOrder);
  const waiting = () => sortWaiting(Object.entries(db().players).map(([id, p]) => ({ id, ...p })).filter((p) => p.waiting));
  assert.deepEqual(waiting().map((p) => p.name), ['Cero', 'Dino']);
  await store.setWaitOrders(moveWaiting(waiting(), late, -1));
  assert.deepEqual(waiting().map((p) => p.name), ['Dino', 'Cero']);
  assert.equal(moveWaiting(waiting(), early, 1).length, 0);
  assert.equal(moveWaiting(waiting(), waiting()[0].id, -1).length, 0);
  assert.equal(moveWaiting(waiting(), waiting().at(-1).id, 1).length, 0);
  const top = waiting()[0];
  await store.promoteFromWaiting(top.id);
  assert.equal(byName(top.name === 'Dino' ? 'Dino' : 'Cero').waiting, false);
  assert.equal(byName('Dino').waiting, false);
  assert.equal(byName('Cero').waiting, true);
  const overflow = overflowPatches([
    { id: 'a', waiting: false, createdAt: 1, rosterAt: 1 },
    { id: 'b', waiting: false, createdAt: 2, rosterAt: 2 },
    { id: 'c', waiting: false, createdAt: 3, rosterAt: 3 },
    { id: 'w', waiting: true, waitOrder: 1, createdAt: 4 },
  ], 2);
  assert.deepEqual(overflow, [{ id: 'c', waiting: true, waitOrder: 2, rosterAt: null }]);
  assert.equal(nextWaitOrder([{ waitOrder: 2 }, { waitOrder: 5 }]), 6);
});

test('14 confirmados se ven igual aunque la hora llegue como Timestamp', () => {
  const rows = [];
  for (let i = 0; i < 14; i++) {
    rows.push({
      id: `p${String(i).padStart(2, '0')}`,
      waiting: false,
      createdAt: 1_000 + i,
      rosterAt: 1_000 + i,
      phone: i % 2 ? '5491100000000' : '',
    });
  }
  const gustavo = rows.map((player) => ({ ...player }));
  const martin = rows.map((player) => ({
    ...player,
    phone: '',
    createdAt: { seconds: Math.floor(player.createdAt / 1000), nanoseconds: (player.createdAt % 1000) * 1e6 },
    rosterAt: { toMillis() { return player.rosterAt; } },
  }));
  const seenBy = (list) => rosterSplit(list);
  const left = seenBy(gustavo);
  const right = seenBy(martin);
  assert.equal(left.waiting.length, 0);
  assert.equal(right.waiting.length, 0);
  assert.deepEqual(left.main.map((player) => player.id), right.main.map((player) => player.id));
  assert.deepEqual(overflowPatches(gustavo.slice(0, 12), 14, { expectedCount: 14 }), []);
  assert.deepEqual(overflowPatches(martin.slice(0, 12), 14, { expectedCount: 14 }), []);
  assert.deepEqual(overflowPatches(gustavo, 12).map((player) => player.id), ['p12', 'p13']);
  assert.deepEqual(overflowPatches(martin, 12).map((player) => player.id), ['p12', 'p13']);
  const narrow = gustavo.map((player) => ({ ...player, waiting: false }));
  const broad = gustavo.map((player, index) => ({ ...player, waiting: index >= 12 }));
  const merged = mergeDocsById({ narrow, broad }, ['broad', 'narrow']);
  assert.equal(merged.filter((player) => player.waiting === true).length, 0);
});

test('link corto: código, url y el mismo destino', () => {
  const code = newShortCode();
  assert.equal(code.length, 8);
  assert.equal(isShortCode(code), true);
  assert.equal(isShortCode('corto'), false);
  assert.equal(isShortCode(`${code}x`), false);
  assert.equal(shortConfirmUrl(code), `${PRODUCTION_ORIGIN}/c/?k=${code}`);
  const token = 't'.repeat(24);
  const landing = confirmTarget({
    m: '2026-10-22_2100',
    p: 'abc',
    t: token,
    href: 'http://127.0.0.1:18431/confirmar.html',
  });
  assert.equal(landing, `http://127.0.0.1:18431/confirmar.html?m=2026-10-22_2100&p=abc&t=${token}`);
});

test('recordatorio: token, link y mensaje', () => {
  const a = newConfirmToken();
  const b = newConfirmToken();
  assert.notEqual(a, b);
  assert.match(a, /^[A-Za-z0-9_-]{24}$/);
  const url = confirmPageUrl({ matchId: '2026-10-22_2100', playerId: 'abc', token: a });
  assert.equal(url, `${PRODUCTION_ORIGIN}/confirmar.html?m=2026-10-22_2100&p=abc&t=${encodeURIComponent(a)}`);
  const msg = reminderMessage({
    player: { name: 'Juan Pérez' },
    match: { date: '2026-10-22', time: '21:00', note: 'Cancha 2' },
    venue: 'Polideportivo Colegiales',
    confirmUrl: url,
    now: new Date('2026-10-19T13:00:00-03:00'),
  });
  assert.equal(msg, `¡Hola Juan! ¿Confirmás que jugás jueves 22/10 21:00?\n\nRespondé en este link: ${url}`);
  assert.equal(msg.includes('hs'), false);
  assert.equal(msg.includes('Pérez'), false);
  assert.equal(msg.includes('Polideportivo'), false);
  assert.ok(waReminderUrl('5491112345678', msg).startsWith('https://wa.me/5491112345678?text='));
  const forced = waReminderUrl('5491112345678', msg, { choice: 'whatsapp', android: true });
  assert.equal(forced.startsWith('https://wa.me/5491112345678?text='), true);
  assert.equal(forced.includes('package='), false);
  const player = { matchId: '2026-10-22_2100', confirmToken: a };
  assert.equal(confirmationAllowed(player, '2026-10-22_2100', a), true);
  assert.equal(confirmationAllowed(player, '2026-10-22_2100', 'otro-token-largo-falso'), false);
  assert.equal(confirmationAllowed(player, 'otro-partido', a), false);
  assert.equal(confirmSummary([{ confirmed: 'si' }, { confirmed: 'no' }, { name: 'x' }]).text, 'Confirmados: 1 · No juegan: 1 · Sin respuesta: 0 · Sin enviar: 1');
});

test('la confirmación de asistencia usa HOY al cruzar la medianoche', () => {
  const roster = [{ id: 'r1', name: 'Ana María López', shortName: 'Ani' }];
  const player = { name: 'Ani', rosterId: 'r1', shortName: 'Ani' };
  const before = new Date('2026-10-19T23:30:00-03:00');
  const after = new Date('2026-10-20T00:30:00-03:00');
  assert.equal(clockTime('17:30'), '17:30');
  assert.equal(clockTime('9:05'), '09:05');
  assert.equal(clockTime('21:00hs'), '');
  assert.equal(attendanceWhen('2026-10-19', before), 'HOY');
  assert.equal(attendanceWhen('2026-10-20', before), 'Mañana');
  assert.equal(attendanceWhen('2026-10-22', before), 'jueves 22/10');
  assert.equal(attendanceWhen('2026-10-19', after), 'lunes 19/10');
  assert.equal(attendanceWhen('2026-10-20', after), 'HOY');
  assert.equal(attendanceWhen('2026-10-21', after), 'Mañana');
  const url = 'https://gustavofarg-hash.github.io/futbol-colegiales/c/?k=Ab3x9Zk2';
  const today = attendanceMessage({ player, roster, when: attendanceWhen('2026-10-19', before), time: '17:30', confirmUrl: url });
  // v239: saluda con la primera palabra del Nombre corto (antes, v127, con el nombre de la ficha).
  assert.equal(today, `¡Hola Ani! ¿Confirmás que jugás HOY 17:30?\n\nRespondé en este link: ${url}`);
  assert.equal(today.includes('Ana'), false);
  assert.equal(today.includes('López'), false);
  assert.equal(today.includes('Ufm0uQ4'), false);
  const rolled = attendanceMessage({ player, roster, when: attendanceWhen('2026-10-19', after), time: '17:30', confirmUrl: url });
  assert.equal(rolled, `¡Hola Ani! ¿Confirmás que jugás lunes 19/10 17:30?\n\nRespondé en este link: ${url}`);
  const named = reminderMessage({
    player, roster, now: before, confirmUrl: url,
    match: { date: '2026-10-19', time: '17:30', note: 'Cancha 2' },
  });
  assert.equal(named, today);
  assert.equal(confirmSlotLabel('2026-10-19', '20:00', before), 'HOY 20:00');
  assert.equal(confirmSlotLabel('2026-10-20', '21:00', before), 'mañana 21:00');
  assert.equal(confirmSlotLabel('2026-10-22', '19:00', before), 'jueves 19:00');
  const phone = 'ab'.repeat(32);
  const group = [
    { id: 'hoy', matchId: 'm1', confirmToken: 'token-hoy-largo-0001', phoneKey: phone },
    { id: 'tarde', matchId: 'm9', confirmToken: 'token-tarde-largo-009', phoneKey: phone },
    { id: 'man', matchId: 'm2', confirmToken: 'token-man-largo-0002', phoneKey: phone },
    { id: 'jue', matchId: 'm3', confirmToken: 'token-jue-largo-0003', phoneKey: phone },
    { id: 'esp', matchId: 'm4', confirmToken: 'token-esp-largo-0004', phoneKey: phone, waiting: true },
    { id: 'pas', matchId: 'm5', confirmToken: 'token-pas-largo-0005', phoneKey: phone },
    { id: 'nop', matchId: 'm6', confirmToken: 'token-nop-largo-0006', phoneKey: phone, noPlay: true },
    { id: 'can', matchId: 'm8', confirmToken: 'token-can-largo-0008', phoneKey: phone },
    { id: 'otr', matchId: 'm7', confirmToken: 'token-otr-largo-0007', phoneKey: 'cd'.repeat(32) },
  ];
  const groupMatches = [
    { id: 'm1', date: '2026-10-19', time: '20:00' },
    { id: 'm9', date: '2026-10-19', time: '17:30' },
    { id: 'm2', date: '2026-10-20', time: '21:00' },
    { id: 'm3', date: '2026-10-22', time: '19:00' },
    { id: 'm4', date: '2026-10-21', time: '18:00' },
    { id: 'm5', date: '2026-10-18', time: '20:00' },
    { id: 'm6', date: '2026-10-23', time: '19:00' },
    { id: 'm7', date: '2026-10-19', time: '22:00' },
    { id: 'm8', date: '2026-10-24', time: '19:00', cancelled: true },
  ];
  const slots = upcomingConfirmSlots({ players: group, matches: groupMatches, player: group[0], now: before });
  assert.deepEqual(slots.map((slot) => confirmSlotText(slot, before)), ['HOY 17:30', 'HOY 20:00']);
  const tomorrowSlots = upcomingConfirmSlots({ players: group, matches: groupMatches, player: group[2], now: before });
  assert.deepEqual(tomorrowSlots.map((slot) => confirmSlotText(slot, before)), ['mañana 21:00']);
  assert.equal(sharedConfirmAnswer(slots), null);
  assert.equal(sharedConfirmAnswer(slots.map((slot) => ({ ...slot, confirmed: 'si' }))), 'si');
  assert.equal(visibleConfirmSlots(slots, before).length, 2);
  const stale = [...slots, ...tomorrowSlots, { token: 'token-jue-largo-0003', playerId: 'jue', date: '2026-10-22', time: '19:00' }];
  assert.deepEqual(visibleConfirmSlots(stale, before, '2026-10-19').map((slot) => slot.date), ['2026-10-19', '2026-10-19']);
  assert.equal(visibleConfirmSlots(slots, new Date('2026-11-15T13:00:00-03:00')).length, 0);
  const manyUrl = 'https://gustavofarg-hash.github.io/futbol-colegiales/confirmar.html?m=m1&p=hoy&t=token-hoy-largo-0001';
  const luciano = { name: 'Luciano Pérez' };
  assert.equal(confirmScheduleText([
    { date: '2026-10-19', time: '18:30' },
    { date: '2026-10-19', time: '17:30' },
  ], before), 'HOY 17:30 y 18:30');
  assert.equal(confirmScheduleText([
    { date: '2026-10-19', time: '21:00' },
    { date: '2026-10-19', time: '17:30' },
    { date: '2026-10-19', time: '18:30' },
  ], before), 'HOY 17:30, 18:30 y 21:00');
  assert.equal(attendanceMessage({
    player: luciano, confirmUrl: manyUrl, now: before,
    slots: [{ date: '2026-10-19', time: '17:30' }, { date: '2026-10-19', time: '18:30' }],
  }), `¡Hola Luciano! ¿Confirmás que jugás HOY 17:30 y 18:30?\n\nRespondé en este link: ${manyUrl}`);
  assert.equal(attendanceMessage({
    player: luciano, confirmUrl: manyUrl, now: before, slots,
  }), `¡Hola Luciano! ¿Confirmás que jugás HOY 17:30 y 20:00?\n\nRespondé en este link: ${manyUrl}`);
  assert.equal(attendanceMessage({
    player: luciano, when: 'Mañana', time: '18:00', confirmUrl: manyUrl,
  }), `¡Hola Luciano! ¿Confirmás que jugás Mañana 18:00?\n\nRespondé en este link: ${manyUrl}`);
});

test('aviso al subir de la espera y lugar reservado', () => {
  const url = 'https://gustavofarg-hash.github.io/futbol-colegiales/confirmar.html?m=2026-10-22_2100&p=p1&t=abc';
  const msg = promotionMessage({
    player: { name: 'Juan Pérez' },
    match: { date: '2026-10-22', time: '21:00' },
    venue: 'Polideportivo Colegiales',
    confirmUrl: url,
  });
  // v315: mensaje corto (sin tipo de fútbol, cancha, «hs.» ni «¿Querés que te deje anotado?»).
  assert.equal(msg, `¡Hola Juan! ¡Se hizo un lugar el Jueves 22/10 a las 21:00! ¿Confirmás tu presencia? Respondé en este link: ${url}`);
  const cinco = promotionMessage({
    player: { name: 'Juan Pérez' },
    match: { date: '2026-10-22', time: '21:00', perTeam: 5 },
    venue: 'Polideportivo Colegiales',
    confirmUrl: url,
  });
  assert.doesNotMatch(cinco, /fútbol|Polideportivo| hs/);
  assert.match(cinco, /^¡Hola Juan! ¡Se hizo un lugar (HOY|mañana \S+|el \S+ 22\/10) a las 21:00! ¿Confirmás tu presencia\? Respondé en este link: \S+$/);
  const held = confirmStatus({ tentative: true, confirmed: 'si' });
  assert.equal(held.text, 'Reservado · a confirmar');
  assert.equal(held.cls, 'reserved');
  // v259: el sí del link no suelta el lugar; queda como dato.
  assert.equal(held.note, 'Respondió que juega');
  assert.equal(held.said, 'si');
  const declined = confirmStatus({ tentative: true, confirmed: 'no' });
  assert.equal(declined.note, 'No juega · se puede liberar el lugar');
  assert.equal(confirmStatus({ confirmed: 'si' }).text, '✅ Confirmó');
  const sum = confirmSummary([
    { tentative: true },
    { tentative: true, confirmed: 'no' },
    { confirmed: 'si' },
    { name: 'x' },
  ]);
  assert.equal(sum.hold, 2);
  assert.equal(sum.si, 1);
  assert.equal(sum.no, 1);
  assert.equal(sum.pending, 0);
  assert.equal(sum.unsent, 1);
  assert.equal(sum.text, 'Confirmados: 1 · A confirmar: 2 · No juegan: 1 · Sin respuesta: 0 · Sin enviar: 1');
  assert.equal(confirmStatus({ waiting: true }), null);
  assert.equal(confirmStatus({ waiting: true, confirmed: 'si' }), null);
  assert.equal(confirmStatus({ waiting: true, confirmed: 'no' }), null);
  const waiting = confirmSummary([
    { waiting: true },
    { waiting: true, confirmed: 'si' },
    { waiting: true, confirmed: 'no' },
    { confirmed: 'si' },
  ]);
  assert.equal(waiting.pending, 0);
  assert.equal(waiting.si, 1);
  assert.equal(waiting.no, 0);
  assert.equal(waiting.hold, 0);
  assert.equal(waiting.text, 'Confirmados: 1 · No juegan: 0 · Sin respuesta: 0 · Sin enviar: 0');
  assert.equal(confirmStatus({ waiting: false }).text, '📨 Sin enviar');
  assert.equal(confirmStatus({ waiting: false, reminderSentAt: 1 }).text, '⏳ Sin respuesta');
  assert.equal(confirmStatus({ confirmed: 'no' }).text, '❌ No juega');
});

test('recordatorio: ventana de 2 horas y links sin abrir el flujo', () => {
  const start = Date.parse('2026-10-19T15:00:00-03:00');
  const match = { id: '2026-10-19_1500', date: '2026-10-19', time: '15:00', startsAt: start, note: 'Cancha 2' };
  const token = 'a'.repeat(24);
  const players = [
    { id: 'p1', name: 'Juan Pérez', phone: '5491112345678', confirmToken: token },
    { id: 'p2', name: 'Sin teléfono', phone: '', confirmToken: 'b'.repeat(24) },
    { id: 'p3', name: 'Sin token', phone: '5491100000000' },
  ];
  const twoH = 2 * 60 * 60 * 1000;
  assert.equal(withinReminderWindow(match, start - twoH), true);
  assert.equal(withinReminderWindow(match, start - twoH - 1), false);
  assert.equal(withinReminderWindow(match, start), true);
  assert.equal(withinReminderWindow(match, start + 1), false);
  assert.equal(needsReminderBanner({ ...match, cancelled: true }, players, start - 60_000), false);
  assert.equal(needsReminderBanner(match, players, start - 60_000), true);
  assert.equal(needsReminderBanner(match, players.map((p) => (p.phone ? { ...p, reminderSentAt: 1 } : p)), start - 60_000), false);
  assert.equal(needsReminderBanner(match, players.map((p) => (p.id === 'p1' ? { ...p, reminderSentAt: 1 } : p)), start - 60_000), true);
  assert.equal(needsReminderBanner(match, [{ name: 'Nadie', phone: '' }], start - 60_000), false);
  assert.equal(needsReminderBanner(match, [{ name: 'Espera', phone: '5491199999999', waiting: true, confirmToken: token }], start - 60_000), false);
  const links = reminderLinks({ match, players, venue: 'Polideportivo Colegiales', now: new Date('2026-11-08T12:00:00-03:00') });
  assert.equal(links.length, 1);
  assert.equal(links[0].name, 'Juan Pérez');
  const withWait = reminderLinks({
    match,
    players: [...players, { id: 'w', name: 'Espera Recordatorio', phone: '5491133333333', confirmToken: token, waiting: true }],
  });
  assert.equal(withWait.length, 1);
  assert.equal(withWait[0].name, 'Juan Pérez');
  assert.deepEqual(reminderAudience([
    { phone: '5491100000001', waiting: true },
    { phone: '5491100000002' },
    { phone: '' },
  ]).map((p) => p.phone), ['5491100000002']);
  assert.equal(links[0].confirmUrl, `${PRODUCTION_ORIGIN}/confirmar.html?m=2026-10-19_1500&p=p1&t=${token}`);
  assert.equal(links[0].id, 'p1');
  assert.ok(links[0].waUrl.startsWith('https://wa.me/5491112345678?text='));
  const short = 'Ab3x9Zk2';
  const shortLinks = reminderLinks({
    match,
    players: [{ ...players[0], shortCode: short }],
    venue: 'Polideportivo Colegiales',
  });
  // v235: aunque el jugador tenga un link corto viejo, el mensaje lleva el link completo.
  assert.equal(shortLinks[0].confirmUrl, `${PRODUCTION_ORIGIN}/confirmar.html?m=2026-10-19_1500&p=p1&t=${token}`);
  assert.equal(decodeURIComponent(shortLinks[0].waUrl).includes(token), true);
  assert.equal(decodeURIComponent(shortLinks[0].waUrl).includes('/c/?k='), false);
  const businessLinks = reminderLinks({ match, players, venue: 'Polideportivo Colegiales', choice: 'business', android: true });
  assert.equal(businessLinks[0].waUrl.startsWith('https://wa.me/5491112345678?text='), true);
  assert.equal(businessLinks[0].waUrl.includes('package='), false);
  assert.equal(businessLinks[0].phone, '5491112345678');
  const text = decodeURIComponent(links[0].waUrl.split('text=')[1]);
  assert.equal(text, `¡Hola Juan! ¿Confirmás que jugás lunes 19/10 15:00?\n\nRespondé en este link: ${links[0].confirmUrl}`);
  assert.equal(text.includes('Cancha 2'), false);
  assert.deepEqual(matchesCrossingReminderWindow([match], start - twoH - 1000, start - twoH + 1000).map((m) => m.id), ['2026-10-19_1500']);
  assert.equal(matchesCrossingReminderWindow([match], start - 1000, start - 500).length, 0);
  const mixed = [
    { id: 'g', name: 'Juan', phone: '5491111111111', confirmToken: token, addedBy: 'Gustavo' },
    { id: 'm', name: 'Nico', phone: '5491122222222', confirmToken: 'b'.repeat(24), addedBy: 'martín' },
  ];
  assert.deepEqual(playersForOrganizer(mixed, 'gustavo').map((p) => p.id), ['g']);
  assert.deepEqual(playersForOrganizer(mixed, 'Martín').map((p) => p.id), ['m']);
  assert.equal(needsReminderBanner(match, playersForOrganizer(mixed, 'Gustavo'), start - 60_000), true);
  const gustavoSent = mixed.map((p) => (p.id === 'g' ? { ...p, reminderSentAt: 1 } : p));
  assert.equal(needsReminderBanner(match, playersForOrganizer(gustavoSent, 'Gustavo'), start - 60_000), false);
  assert.equal(needsReminderBanner(match, playersForOrganizer(gustavoSent, 'Martín'), start - 60_000), true);
});

test('elegir un guardado deja solo ese resultado', () => {
  const found = [
    { id: 'luciano', name: 'Luciano Faidutti' },
    { id: 'sobrino', name: 'Sobrino de Lucho F. 1' },
  ];
  assert.deepEqual(visibleRosterHits(found, '', false).map((p) => p.id), ['luciano', 'sobrino']);
  assert.deepEqual(visibleRosterHits(found, 'luciano', true).map((p) => p.id), ['luciano']);
  assert.deepEqual(visibleRosterHits(found, 'nadie', true), []);
  assert.deepEqual(visibleRosterHits(found, 'luciano', false).map((p) => p.id), ['luciano', 'sobrino']);
});

test('búsqueda del plantel: nombre, apellido y teléfono', () => {
  const roster = [
    { id: '1', name: 'Ernesto Pereira', phone: '5491122223333' },
    { id: '2', name: 'José Pérez', phone: '5491144445555' },
    { id: '3', name: 'Ana Gómez', phone: '5491199990000' },
  ];
  const names = (q) => searchRoster(roster, q).map((p) => p.name);
  assert.deepEqual(names('ERN'), ['Ernesto Pereira']);
  assert.deepEqual(names('ern'), ['Ernesto Pereira']);
  assert.deepEqual(names('Pereira'), ['Ernesto Pereira']);
  assert.deepEqual(names('pereir'), ['Ernesto Pereira']);
  assert.deepEqual(names('perez'), ['José Pérez']);
  assert.deepEqual(names('JOSE'), ['José Pérez']);
  assert.deepEqual(names('NES'), []);
  assert.equal(rosterHit(roster[0], 'eira'), false);
  assert.deepEqual(names('2222-3333'), ['Ernesto Pereira']);
  assert.deepEqual(searchRoster([{ id: '9', name: 'Ernesto Pereira', shortName: 'Tito' }], 'tito').map((p) => p.name), ['Ernesto Pereira']);
  const owned = [
    { id: 'g', name: 'De Gustavo', createdBy: 'Gustavo', createdByUid: 'gustavo' },
    { id: 'm', name: 'De Martín', createdBy: 'Martín', createdByUid: 'martin' },
    { id: 'old', name: 'Sin dueño' },
  ];
  const gustavo = rosterForOrganizer(owned, { uid: 'gustavo', name: 'Gustavo' }).map((person) => person.name);
  const martin = rosterForOrganizer(owned, { uid: 'martin', name: 'Martín' }).map((person) => person.name);
  assert.deepEqual(gustavo, ['De Gustavo', 'Sin dueño']);
  assert.deepEqual(martin, ['De Martín', 'Sin dueño']);
  assert.deepEqual(searchRoster(rosterForOrganizer(owned, { uid: 'martin', name: 'Martín' }), 'gustavo'), []);
  assert.equal(displayName({ name: 'Ernesto Pereira', rosterId: '9' }, [{ id: '9', name: 'Ernesto Pereira', shortName: 'Tito' }]), 'Tito');
  // El apodo cargado en el jugador del partido manda sobre el de la ficha (Editar jugador).
  assert.equal(displayName({ name: 'Ernesto Pereira', rosterId: '9', shortName: 'Viejo' }, [{ id: '9', name: 'Ernesto Pereira' }]), 'Viejo');
  assert.equal(displayName({ name: 'Ernesto Pereira', rosterId: '9', shortName: 'Ernes' }, [{ id: '9', name: 'Ernesto Pereira', shortName: 'Tito' }]), 'Ernes');
  assert.equal(displayName({ name: 'Ernesto Pereira', rosterId: '9', shortName: '' }, [{ id: '9', name: 'Ernesto Pereira', shortName: 'Tito' }]), 'Tito');
  assert.equal(nickOf({ name: 'Ernesto Pereira', rosterId: '9' }, [{ id: '9', name: 'Ernesto Pereira' }]), '');
  assert.equal(displayName({ name: 'Ernesto Pereira', shortName: 'Tito' }, []), 'Tito');
  // Sin rosterId, el apodo llega por el WhatsApp que coincide con la ficha.
  assert.equal(displayName({ name: 'Facundo Ficcion', phone: '5491155550123' }, [{ id: '7', name: 'Facundo Ficcion', phone: '5491155550123', shortName: 'Facu' }]), 'Facu');
  assert.equal(displayName({ name: 'Facundo Ficcion', rosterId: 'borrado', phone: '5491155550123' }, [{ id: '7', name: 'Facundo F.', phone: '5491155550123', shortName: 'Facu' }]), 'Facu');
  assert.equal(displayName({ name: 'Otro', phone: '5491100000000' }, [{ id: '7', name: 'Facundo Ficcion', phone: '5491155550123', shortName: 'Facu' }]), 'Otro');
  // El nombre completo se muestra al lado solo si en la fila se ve el apodo.
  assert.equal(fullNameBehind({ name: 'Ernesto Pereira', rosterId: '9' }, [{ id: '9', name: 'Ernesto Pereira', shortName: 'Tito' }]), 'Ernesto Pereira');
  assert.equal(fullNameBehind({ name: 'Ernesto Pereira', rosterId: '9' }, [{ id: '9', name: 'Ernesto Pereira' }]), '');
  assert.equal(fullNameBehind({ name: 'Tito', rosterId: '9' }, [{ id: '9', name: 'Tito', shortName: 'tito' }]), '');
  assert.equal(cleanShortName('  Tito   '), 'Tito');
  assert.equal(rosterMatchCount([
    { matchId: 'a', rosterId: '1' },
    { matchId: 'a', rosterId: '1', waiting: true },
    { matchId: 'b', name: 'Luis Gómez', phone: '5491166667777' },
  ], { id: '1', name: 'Luis Gómez', phone: '5491166667777' }), 2);
  assert.equal(rosterMatchCount([], { id: '1', name: 'Luis' }), 0);
  assert.equal(rosterInMatchMessage('Luis Gómez', 1), 'Luis Gómez está anotado en 1 partido. Quitalo de esos partidos antes de borrarlo de Jugadores.');
  assert.deepEqual(names('+54 9 11 4444'), ['José Pérez']);
  assert.deepEqual(names('11 9999 0000'), ['Ana Gómez']);
  assert.deepEqual(names(''), ['Ana Gómez', 'Ernesto Pereira', 'José Pérez']);
});

test('la lista usa el WhatsApp de la ficha que el organizador ya tiene', () => {
  const phone = '5491166661010';
  const key = phoneIdentity({ phone });
  const roster = [{
    id: 'shared',
    name: 'Díaz de Martín',
    phone,
    phoneKey: key,
    holders: ['gustavo', 'martin'],
    createdByUid: 'gustavo',
  }];
  const player = { id: 'p1', name: 'Compartido Díaz', rosterId: 'shared', phone: '', phoneKey: key, hasPhone: true, phonePrivate: true };
  assert.equal(visibleRosterPhone(player, roster, { uid: 'martin', name: 'Martín' }), phone);
  assert.equal(visibleRosterPhone({ ...player, rosterId: '' }, roster, { uid: 'martin', name: 'Martín' }), phone);
  assert.equal(visibleRosterPhone(player, roster, { uid: 'otro', name: 'Otro' }), '');
  assert.equal(visibleRosterPhone({ name: 'Díaz de Martín' }, roster, { uid: 'martin', name: 'Martín' }), '');
  const empty = [{ id: 'shared', name: 'Sin número', phone: '', holders: ['martin'], createdByUid: 'martin' }];
  assert.equal(visibleRosterPhone({ rosterId: 'shared', phoneKey: key, hasPhone: true }, empty, { uid: 'martin', name: 'Martín' }), '');
});

test('perfil: partidos pasados, día y horario más frecuentes', () => {
  const now = Date.parse('2026-10-19T13:00:00-03:00');
  const match = (id, date, time) => ({ id, date, time, startsAt: toEpoch(date, time) });
  const matches = [
    match('j1', '2026-10-15', '21:00'),
    match('j2', '2026-10-08', '21:00'),
    match('m1', '2026-10-13', '19:00'),
    match('fut', '2026-10-22', '21:00'),
    match('esp', '2026-10-01', '21:00'),
  ];
  const phone = '5491122223333';
  const on = (matchId, extra = {}) => ({ matchId, phone, waiting: false, ...extra });
  const players = [
    on('j1', { paid: true, amount: 5000, method: 'transferencia', confirmed: 'si' }),
    on('j2', { confirmed: 'no' }),
    on('m1'),
    on('fut', { paid: true, amount: 5000, confirmed: 'si' }),
    { matchId: 'esp', phone, waiting: true, paid: true, amount: 9000 },
    on('j1', { phone: '5491100000000' }),
  ];
  const stats = playerStats({ phone, players, matches, now });
  assert.equal(stats.played, 3);
  assert.equal(stats.summary, 'Mayormente jueves · 21:00');
  assert.deepEqual(stats.dates.map((d) => d.date), ['2026-10-15', '2026-10-13', '2026-10-08']);
  assert.equal(playerStats({ phone, players: [], matches, now }).played, 0);
  assert.equal(playerStats({ phone, players, matches, now }).summary.includes('22/10'), false);
  const record = playerRecord({ phone, players, matches });
  assert.equal(record.paidText, 'Pagó $10.000 en 2 partidos');
  assert.equal(record.confirmText, 'Confirmó 2 de 3');
  assert.equal(playerRecord({
    phone: '5491100001111',
    players: [{ matchId: 'esp', phone: '5491100001111', waiting: true }],
    matches,
  }).confirmText, '');
  assert.deepEqual(keptSignupIds(['libre', 'lleno', 'ya', 'fuera'], [
    { id: 'libre', existing: false },
    { id: 'lleno', existing: false },
    { id: 'ya', existing: true },
  ]), ['libre', 'lleno']);
  const ledger = paymentLedger({ phone, players, matches });
  assert.equal(ledger.totalText, 'Pagó $10.000');
  assert.equal(ledger.months[0].text, 'Oct 2026: $10.000');
  assert.deepEqual(ledger.byOrganizer.map((row) => row.name), ['Sin especificar']);
  assert.equal(monthLabel('2026-10'), 'Oct 2026');
  const notes = sortedNotes([
    { id: 'a', createdAt: 1, text: 'vieja' },
    { id: 'b', createdAt: 5, text: 'nueva' },
  ]);
  assert.deepEqual(notes.map((n) => n.text), ['nueva', 'vieja']);
});

test('un suspendido no se anota, ni el otro organizador, y el partido donde ya está sigue', async () => {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  store.key = 'f7c-test-susp';
  store.setActor({ uid: 'gustavo', name: 'Gustavo', role: 'admin' });
  const id = await store.addRoster({ name: 'Suspendido Pérez', phone: '5491166668080' }, 'Gustavo');
  const first = await store.addMatch({ date: '2026-11-21', time: '21:00', capacity: 14 }, 'Gustavo');
  await store.addPlayer({ id: first }, { name: 'Suspendido Pérez', phone: '5491166668080', rosterId: id }, 'Gustavo');
  await assert.rejects(
    () => store.setSuspension(id, { note: '   ', date: '2026-10-19' }),
    (error) => error?.code === 'invalid-note',
  );
  await store.setSuspension(id, { note: 'Llegó tarde tres veces', date: '2026-10-19' });
  const saved = JSON.parse(mem.get('f7c-test-susp'));
  const mine = saved.rosterSuspensions[`${id}_gustavo`];
  assert.equal(mine.suspended, true);
  assert.equal(mine.suspensionNote, 'Llegó tarde tres veces');
  assert.equal(mine.suspensionDate, '2026-10-19');
  assert.equal(saved.roster[id].suspended, undefined);
  await assert.rejects(() => store.setSuspended(id, false), (error) => error?.code === 'invalid-note');
  await store.setSuspended(id, false, 'Pagó lo que debía');
  let lifted = JSON.parse(mem.get('f7c-test-susp')).rosterSuspensions[`${id}_gustavo`];
  const past = Object.values(JSON.parse(mem.get('f7c-test-susp')).suspensionHistory);
  assert.equal(lifted.suspended, false);
  assert.equal(lifted.history.length, 0);
  assert.equal(past.length, 1);
  assert.equal(past[0].date, '2026-10-19');
  assert.equal(past[0].note, 'Llegó tarde tres veces');
  assert.match(past[0].lifted, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(past[0].liftNote, 'Pagó lo que debía');
  await store.setSuspension(id, { note: 'No avisó', date: '2026-11-01' });
  lifted = JSON.parse(mem.get('f7c-test-susp')).rosterSuspensions[`${id}_gustavo`];
  assert.equal(lifted.suspended, true);
  assert.equal(lifted.suspensionNote, 'No avisó');
  assert.equal(Object.values(JSON.parse(mem.get('f7c-test-susp')).suspensionHistory)[0].note, 'Llegó tarde tres veces');
  assert.equal(Object.values(saved.players).length, 1);
  const second = await store.addMatch({ date: '2026-11-22', time: '21:00', capacity: 14 }, 'Gustavo');
  await assert.rejects(
    () => store.addPlayer({ id: second }, { name: 'Suspendido Pérez', phone: '5491166668080', rosterId: id }, 'Gustavo'),
    (error) => error?.code === 'suspended' && error.message === SUSPENDED_TEXT,
  );
  store.setActor({ uid: 'martin', name: 'Martín', role: 'organizer' });
  await assert.rejects(() => store.setSuspended(id, false), (error) => error?.code === 'edit-locked');
  await assert.rejects(() => store.setSuspension(id, { note: 'Otro motivo', date: '2026-10-19' }), (error) => error?.code === 'edit-locked');
  await assert.rejects(
    () => store.addPlayer({ id: second }, { name: 'Suspendido Pérez', phone: '5491166668080' }, 'Martín'),
    (error) => error?.code === 'suspended',
  );
  await store.addRoster({ name: 'Suspendido Pérez', phone: '5491166668080' }, 'Martín');
  await store.setSuspended(id, false);
  assert.equal(JSON.parse(mem.get('f7c-test-susp')).rosterSuspensions[`${id}_gustavo`].suspended, true);
  await assert.rejects(
    () => store.addPlayer({ id: second }, { name: 'Suspendido Pérez', phone: '5491166668080', rosterId: id }, 'Martín'),
    (error) => error?.code === 'suspended',
  );
  const solo = await store.addMatch({
    date: '2026-11-23', time: '21:00', capacity: 14,
    access: { solo: true, viewers: ['martin'], viewerNames: [], adders: ['martin'], adderNames: [], limits: [], createdByUid: 'martin' },
  }, 'Martín');
  await store.addPlayer({ id: solo }, { name: 'Suspendido Pérez', phone: '5491166668080', rosterId: id }, 'Martín');
  assert.equal(Object.values(JSON.parse(mem.get('f7c-test-susp')).players).length, 2);
  store.setActor({ uid: 'gustavo', name: 'Gustavo', role: 'admin' });
  for (let i = 0; i < 12; i += 1) {
    await store.setSuspension(id, { note: `Vez ${i}`, date: '2026-10-19' });
    await store.setSuspended(id, false, `Se levantó ${i}`);
  }
  const all = Object.values(JSON.parse(mem.get('f7c-test-susp')).suspensionHistory);
  assert.equal(all.length, 13);
  assert.ok(all.some((item) => item.note === 'Vez 11' && item.liftNote === 'Se levantó 11'));
  assert.equal(JSON.parse(mem.get('f7c-test-susp')).rosterSuspensions[`${id}_gustavo`].history.length, 0);
});

test('el comportamiento arranca en 10, el ajuste mueve el promedio y la suspensión entra al historial', async () => {
  assert.equal(formatBehaviorScore(behaviorScore([])), '10/10');
  assert.equal(formatBehaviorScore(behaviorScore([{ points: -1.5 }])), '8,5/10');
  assert.equal(formatBehaviorScore(behaviorScore([{ points: -20 }])), '0/10');
  assert.equal(formatBehaviorScore(behaviorScore([{ points: 5 }])), '10/10');
  assert.equal(formatBehaviorPoints(-0.5), '−0,5');
  assert.equal(formatBehaviorPoints(0.5), '+0,5');
  assert.equal(parseBehaviorPoints('-0,5').points, -0.5);
  assert.equal(parseBehaviorPoints('0,3').ok, false);
  assert.equal(parseBehaviorPoints('0').ok, false);
  const rosterId = 'ana';
  const lines = behaviorTimeline({
    rosterId,
    now: Date.parse('2026-10-19T13:00:00-03:00'),
    entries: [{
      id: 'e1', rosterId, type: 'manual', points: -0.5, reason: 'Llegó tarde', comment: 'Se fue',
      createdByUid: 'gustavo', createdByName: 'Gustavo', createdAt: Date.parse('2026-10-19T15:00:00-03:00'),
    }],
    suspensions: [{ rosterId, ownerUid: 'gustavo', suspended: true, suspensionNote: 'No avisó', suspensionDate: '2026-10-18' }],
    suspensionHistory: [{ rosterId, ownerUid: 'gustavo', date: '2026-10-01', note: 'Faltó', lifted: '2026-10-02', liftNote: 'Volvió', at: Date.parse('2026-10-02T12:00:00-03:00') }],
    nameOf: () => 'Gustavo',
  }).map(behaviorLine);
  assert.match(lines[0], /19\/10\/2026 · Llegó tarde · −0,5 · Se fue · Gustavo/);
  assert.ok(lines.some((line) => line.includes('Suspendido · No avisó') && line.includes('Gustavo')));
  assert.ok(lines.some((line) => line.includes('Suspensión levantada') && line.includes('Volvió')));
  assert.ok(lines.indexOf(lines.find((line) => line.includes('No avisó'))) < lines.indexOf(lines.find((line) => line.includes('Suspensión levantada'))));
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  store.key = 'f7c-test-behavior';
  store.setActor({ uid: 'gustavo', name: 'Gustavo', role: 'admin' });
  const id = await store.addRoster({ name: 'Ana Gómez', phone: '5491166669090' }, 'Gustavo');
  await assert.rejects(() => store.addBehavior(id, { points: 0.3, reason: 'Raro' }), (error) => error?.code === 'invalid-behavior');
  await store.addBehavior(id, { points: '-0,5', reason: 'Llegó tarde', comment: 'Se fue antes' });
  const saved = JSON.parse(mem.get('f7c-test-behavior'));
  const entry = Object.values(saved.behavior)[0];
  assert.equal(entry.rosterId, id);
  assert.equal(entry.type, 'manual');
  assert.equal(entry.points, -0.5);
  assert.equal(entry.createdByName, 'Gustavo');
  assert.equal(entry.matchId, '');
  const logged = Object.values(saved.log).find((row) => row.type === 'ajuste de comportamiento');
  assert.equal(logged.actorName, 'Gustavo');
  assert.equal(logged.playerName, 'Ana Gómez');
  assert.match(logged.detail, /−0,5 · Llegó tarde · Se fue antes/);
  assert.ok(logged.at > 0);
  store.setActor({ uid: 'martin', name: 'Martín', role: 'organizer' });
  await assert.rejects(() => store.addBehavior(id, { points: -0.5, reason: 'Otro' }), (error) => error?.code === 'edit-locked');
  store.setActor({ uid: 'gustavo', name: 'Gustavo', role: 'admin' });
  const [first, second] = await Promise.all([
    store.addBehavior(id, { type: 'falta', points: -1, reason: 'discutió en el partido' }),
    store.addBehavior(id, { type: 'falta', points: -1, reason: 'discutió en el partido' }),
  ]);
  assert.equal(first, second);
  const doubled = JSON.parse(mem.get('f7c-test-behavior'));
  assert.equal(Object.values(doubled.behavior).filter((row) => row.reason === 'discutió en el partido').length, 1);
  await assert.rejects(() => {
    store.setActor({ uid: 'martin', name: 'Martín', role: 'organizer' });
    return store.deleteBehavior(first);
  }, (error) => error?.code === 'permission-denied');
  store.setActor({ uid: 'gustavo', name: 'Gustavo', role: 'admin' });
  await store.deleteBehavior(first);
  const gone = JSON.parse(mem.get('f7c-test-behavior'));
  assert.equal(gone.behavior[first], undefined);
  assert.ok(Object.values(gone.log).some((row) => row.type === 'entrada borrada' && row.actorName === 'Gustavo' && row.playerName === 'Ana Gómez'));
});

test('la baja calcula los puntos según la hora de Buenos Aires', () => {
  const now = new Date('2026-10-19T13:00:00-03:00');
  const at = (time, day = '2026-10-19') => bajaDeduction({ date: day, time, now });
  assert.equal(at('21:00', '2026-10-20').points, 0);
  assert.equal(at('21:00', '2026-10-18').id, 'started');
  assert.equal(at('21:00').points, -0.5);
  assert.equal(at('16:01').points, -0.5);
  assert.equal(at('16:00').points, -2);
  assert.equal(at('14:00').points, -2);
  assert.equal(at('13:59').points, -4);
  assert.equal(at('13:01').points, -4);
  assert.equal(at('13:00').points, -8);
  assert.equal(at('12:00').suggestSuspend, true);
  const preview = bajaPreview({ name: 'Ana', date: '2026-10-19', time: '21:00', now });
  assert.equal(preview.box, 'Corresponde: −0,5 (Se bajó el mismo día, más de 3 h antes)');
  assert.equal(bajaDeduction({ date: '2026-10-19', time: '12:00', now }).label, 'No fue sin avisar');
  assert.equal(bajaReasonText('Menos de 1 h antes'), 'Se bajó con menos de 1 h');
  assert.equal(bajaReasonText('Después del inicio, conviene suspender'), 'No fue sin avisar');
  assert.equal(removalDeducts({ waiting: true }), false);
  assert.equal(removalDeducts({ waiting: false }), true);
  assert.equal(removalDeducts({ noPlay: true }), true);
  assert.equal(removalDeducts(null), false);
  assert.match(preview.headline, /Ana · Lunes 19\/10 · 21:00 hs/);
  assert.match(preview.nowLine, /Ahora son las 13:00 · falta 8 h/);
  assert.equal(parseBajaPoints('0').points, 0);
  assert.equal(parseBajaPoints('2').points, -2);
  assert.equal(parseBajaPoints('0,5').points, -0.5);
  assert.equal(parseBajaPoints('−0,5').points, -0.5);
  assert.equal(parseBajaPoints('0,3').ok, false);
  assert.equal(parseBajaPoints('10,5').ok, false);
  assert.equal(stepPointInput('0,5', 0.5), '1');
  assert.equal(stepPointInput('0', -0.5), '0');
  assert.equal(stepPointInput('10', 0.5), '10');
  assert.equal(stepPointInput('9,5', 0.5), '10');
  assert.equal(stepPointInput('-0,5', -0.5, { signed: true }), '−1');
  assert.equal(stepPointInput('-10', -0.5, { signed: true }), '−10');
  assert.equal(stepPointInput('10', 0.5, { signed: true }), '+10');
  assert.equal(faltaReasonText('No avisó'), 'Faltó sin aviso');
});

test('las notas de un jugador compartido las ve solo quien las escribió', async () => {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  store.key = 'f7c-test-notes';
  store.setActor({ uid: 'gustavo', name: 'Gustavo', role: 'admin' });
  const id = await store.addRoster({ name: 'Nota Privada', phone: '5491100007777' }, 'Gustavo');
  const raw = JSON.parse(mem.get('f7c-test-notes'));
  raw.roster[id].notes = [{ id: 'vieja', matchId: 'm1', matchDate: '2026-10-20', matchTime: '21:00', text: 'La anotó Gustavo', createdAt: 1, updatedAt: 1 }];
  mem.set('f7c-test-notes', JSON.stringify(raw));
  const listen = () => new Promise((resolve) => {
    const off = store.subscribe((view) => { off(); resolve(view); });
  });
  store.setActor({ uid: 'martin', name: 'Martín', role: 'organizer' });
  await store.addRoster({ name: 'Nota Privada', phone: '5491100007777' }, 'Martín');
  const martin = await listen();
  assert.equal(martin.rosterNotes[id], undefined);
  const saved = JSON.parse(mem.get('f7c-test-notes'));
  assert.equal(saved.roster[id].notes, undefined);
  assert.equal(saved.rosterNotes[`${id}_gustavo`].notes[0].text, 'La anotó Gustavo');
  await store.patchRoster(id, { notes: [{ id: 'martin', matchId: 'm1', matchDate: '2026-10-20', matchTime: '21:00', text: 'La anotó Martín', createdAt: 2, updatedAt: 2 }] });
  const martinAgain = await listen();
  assert.equal(martinAgain.rosterNotes[id].length, 1);
  assert.equal(martinAgain.rosterNotes[id][0].text, 'La anotó Martín');
  store.setActor({ uid: 'gustavo', name: 'Gustavo', role: 'admin' });
  const gustavo = await listen();
  assert.equal(gustavo.rosterNotes[id].length, 1);
  assert.equal(gustavo.rosterNotes[id][0].text, 'La anotó Gustavo');
  store.setActor({ uid: 'martin', name: 'Martín', role: 'organizer' });
  const other = await store.addRoster({ name: 'Otra ficha', phone: '5491100008888' }, 'Martín');
  await store.patchRoster(other, { notes: [{ id: 'extra', matchId: 'm1', matchDate: '2026-10-21', matchTime: '21:00', text: 'Nota de la otra ficha', createdAt: 3, updatedAt: 3 }] });
  const kept = await store.updateRoster(other, { name: 'Nota Privada', phone: '5491100007777' });
  assert.equal(kept, id);
  const merged = JSON.parse(mem.get('f7c-test-notes'));
  assert.equal(merged.roster[other], undefined);
  assert.deepEqual(merged.rosterNotes[`${id}_martin`].notes.map((note) => note.text).sort(), ['La anotó Martín', 'Nota de la otra ficha']);
  assert.equal(merged.rosterNotes[`${id}_gustavo`].notes[0].text, 'La anotó Gustavo');
  assert.equal(merged.rosterNotes[`${other}_martin`], undefined);
});

test('no se borra de Jugadores si tiene deuda, crédito, partidos jugados o está anotado', () => {
  const now = new Date('2026-10-19T16:00:00Z').getTime();
  const person = { id: 'r1', name: 'Luis' };
  const organizer = { uid: 'gustavo', name: 'Gustavo' };
  const past = { id: 'pas', date: '2026-10-15', time: '21:00' };
  const next = { id: 'fut', date: '2026-10-20', time: '21:00' };
  const empty = { person, players: [], matches: [], credits: [], organizer, now };
  assert.deepEqual(rosterDeleteReasons(empty), []);
  assert.deepEqual(rosterDeleteReasons({
    ...empty, matches: [next], players: [{ id: 'a', matchId: 'fut', rosterId: 'r1', name: 'Luis', waiting: true }],
  }), ['Está anotado en un partido']);
  assert.deepEqual(rosterDeleteReasons({
    ...empty, matches: [next], players: [{ id: 'a', matchId: 'fut', rosterId: 'r1', name: 'Luis', noPlay: true }],
  }), ['Está anotado en un partido']);
  assert.deepEqual(rosterDeleteReasons({
    ...empty, matches: [next], players: [{ id: 'a', matchId: 'fut', rosterId: 'r1', name: 'Luis', tentative: true }],
  }), ['Está anotado en un partido']);
  assert.deepEqual(rosterDeleteReasons({
    ...empty, matches: [past], players: [{ id: 'a', matchId: 'pas', rosterId: 'r1', name: 'Luis', signedUpWith: 'gustavo', signedUpWithName: 'Gustavo' }],
  }), ['Tiene deuda', 'Jugó partidos']);
  assert.deepEqual(rosterDeleteReasons({
    ...empty, matches: [past], players: [{ id: 'a', matchId: 'pas', rosterId: 'r1', name: 'Luis', noPlay: true, signedUpWith: 'gustavo', signedUpWithName: 'Gustavo' }],
  }), ['Tiene deuda']);
  assert.deepEqual(rosterDeleteReasons({
    ...empty, matches: [past], players: [{ id: 'a', matchId: 'pas', rosterId: 'r1', name: 'Luis', waiting: true }],
  }), []);
  assert.deepEqual(rosterDeleteReasons({
    ...empty,
    matches: [past],
    players: [{ id: 'a', matchId: 'pas', rosterId: 'r1', name: 'Luis', signedUpWith: 'martin', signedUpWithName: 'Martín', paid: true, amount: 5000, receivedBy: 'Martín' }],
    credits: [{ personKey: 'r:r1', organizerUid: 'martin', amount: 1000 }],
  }), ['Jugó partidos']);
  assert.deepEqual(rosterDeleteReasons({
    ...empty, credits: [{ personKey: 'r:r1', organizerUid: 'gustavo', amount: 2500 }],
  }), ['Tiene crédito']);
});

test('el mismo WhatsApp de otro organizador es el mismo jugador', async () => {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  store.key = 'f7c-test-share';
  store.setActor({ uid: 'gustavo', name: 'Gustavo', role: 'admin' });
  const shared = await store.addRoster({ name: 'Juan Compartido', phone: '5491155550101', shortName: 'Juan' }, 'Gustavo');
  await store.adjustCredit({ personKey: `p:${phoneIdentity({ phone: '5491155550101' })}`, organizerUid: 'gustavo', organizerName: 'Gustavo', name: 'Juan Compartido', delta: 4000 }, 'Gustavo');
  const matchId = await store.addMatch({ date: '2026-11-03', time: '21:00', capacity: 14, price: 5000 }, 'Gustavo');
  store.setActor({ uid: 'martin', name: 'Martín', role: 'organizer' });
  const own = await store.addRoster({ name: 'Pedro Propio', phone: '' }, 'Martín');
  const match = JSON.parse(mem.get('f7c-test-share')).matches[matchId];
  const playerId = await store.addPlayer({ ...match, id: matchId }, { name: 'Pedro Propio', phone: '', rosterId: own }, 'Martín');
  await store.adjustCredit({ personKey: `r:${own}`, organizerUid: 'martin', organizerName: 'Martín', name: 'Pedro Propio', delta: 1500 }, 'Martín');
  const linked = await store.addRoster({ name: 'Juan de Martín', phone: '11 5555-0101', shortName: 'Compa' }, 'Martín');
  assert.equal(linked, shared);
  await assert.rejects(() => store.addRoster({ name: 'Otra vez', phone: '5491155550101' }, 'Martín'), (error) => error.code === 'roster-duplicate' && error.rosterId === shared);
  const kept = await store.updateRoster(own, { name: 'Juan de Martín', phone: '5491155550101', shortName: 'Compa' });
  assert.equal(kept, shared);
  const saved = JSON.parse(mem.get('f7c-test-share'));
  assert.equal(saved.roster[own], undefined);
  // v249: el nombre que escribió Martín queda como suyo; el de Gustavo no cambia.
  assert.equal(saved.roster[shared].name, 'Juan Compartido');
  assert.equal(saved.roster[shared].shortName, 'Juan');
  assert.deepEqual(saved.roster[shared].names, { martin: { name: 'Juan De Martín', shortName: 'Compa' } });
  assert.deepEqual(saved.roster[shared].holders, ['gustavo', 'martin']);
  assert.equal(saved.players[playerId].rosterId, shared);
  assert.equal(saved.contacts.roster[shared].phone, '5491155550101');
  assert.ok(saved.contacts.roster[shared].readers.includes('martin'));
  const martinCredit = Object.values(saved.credits).find((row) => row.organizerUid === 'martin');
  const gustavoCredit = Object.values(saved.credits).find((row) => row.organizerUid === 'gustavo');
  assert.equal(martinCredit.amount, 1500);
  assert.equal(gustavoCredit.amount, 4000);
  assert.equal(martinCredit.personKey, gustavoCredit.personKey);
  store.setActor({ uid: 'gustavo', name: 'Gustavo', role: 'admin' });
  await assert.rejects(() => store.deleteRoster(shared), (error) => error.code === 'roster-delete-blocked' && error.reasons.includes('Tiene crédito') && (error.reasons.includes('Está anotado en un partido') || error.reasons.includes('Jugó partidos')) && !error.reasons.includes('Tiene deuda'));
  await store.deletePlayer(playerId);
  await store.adjustCredit({ personKey: `p:${phoneIdentity({ phone: '5491155550101' })}`, organizerUid: 'gustavo', organizerName: 'Gustavo', name: 'Juan de Martín', delta: -4000 }, 'Gustavo');
  await store.deleteRoster(shared);
  assert.equal(JSON.parse(mem.get('f7c-test-share')).roster[shared].holders.includes('gustavo'), false);
  assert.equal(JSON.parse(mem.get('f7c-test-share')).roster[shared].holders.includes('martin'), true);
});

test('plantel demo: no duplica por teléfono', async () => {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  store.key = 'f7c-test-roster';
  const id = await store.addRoster({ name: 'Ernesto Pereira', phone: '5491122223333' }, 'Gustavo');
  await assert.rejects(() => store.addRoster({ name: 'Otro', phone: '5491122223333' }, 'Martín'), /WhatsApp/);
  assert.equal(Object.keys(JSON.parse(mem.get('f7c-test-roster')).roster).length, 1);
  store.setActor({ uid: 'gustavo', name: 'Gustavo' });
  await store.updateRoster(id, { name: 'Ernesto P.', phone: '5491122223333' });
  assert.equal(JSON.parse(mem.get('f7c-test-roster')).roster[id].name, 'Ernesto P.');
  const matchId = await store.addMatch({ date: '2026-10-27', time: '21:00', capacity: 14 }, 'Gustavo');
  const match = JSON.parse(mem.get('f7c-test-roster')).matches[matchId];
  const playerId = await store.addPlayer({ ...match, id: matchId }, { name: 'Ernesto P.', rosterId: id, phone: '' }, 'Gustavo');
  await store.updateRoster(id, { name: 'Ernesto P.', shortName: 'Tito' });
  const saved = JSON.parse(mem.get('f7c-test-roster'));
  assert.equal(saved.roster[id].shortName, 'Tito');
  assert.equal(saved.players[playerId].shortName, 'Tito');
  await store.updateRoster(id, { shortName: '' });
  const cleared = JSON.parse(mem.get('f7c-test-roster'));
  assert.equal(cleared.roster[id].shortName, undefined);
  assert.equal(cleared.players[playerId].shortName, '');
  // v288: otro organizador guarda su apodo en names.{uid}, sin tocar la ficha ni la fila de otro.
  store.setActor({ uid: 'martin', name: 'Martín', role: 'organizer' });
  await store.setRosterNick(id, 'Nope');
  const byOther = JSON.parse(mem.get('f7c-test-roster'));
  assert.equal(byOther.roster[id].shortName, undefined);
  assert.equal(byOther.roster[id].name, 'Ernesto P.');
  assert.deepEqual(byOther.roster[id].names.martin, { name: 'Ernesto P.', shortName: 'Nope' });
  assert.equal(byOther.players[playerId].shortName, '');
  await store.setPlayerShortName(playerId, '  Ernes ');
  assert.equal(JSON.parse(mem.get('f7c-test-roster')).players[playerId].shortName, 'Ernes');
  // El admin también guarda su names.{uid}; no pisa el shortName de la ficha ni la fila de otro.
  store.setActor({ uid: 'jefe', name: 'Jefe', role: 'admin' });
  await store.setRosterNick(id, 'Vini');
  const byAdmin = JSON.parse(mem.get('f7c-test-roster'));
  assert.equal(byAdmin.roster[id].shortName, undefined);
  assert.equal(byAdmin.roster[id].name, 'Ernesto P.');
  assert.deepEqual(byAdmin.roster[id].names.jefe, { name: 'Ernesto P.', shortName: 'Vini' });
  assert.deepEqual(byAdmin.roster[id].names.martin, { name: 'Ernesto P.', shortName: 'Nope' });
  assert.equal(byAdmin.players[playerId].shortName, 'Ernes');
  await store.setPlayerShortName(playerId, '');
  assert.equal(JSON.parse(mem.get('f7c-test-roster')).players[playerId].shortName, undefined);
  store.setActor({ uid: 'gustavo', name: 'Gustavo' });
  await assert.rejects(() => store.deleteRoster(id), (error) => error.code === 'roster-delete-blocked' && error.reasons.includes('Jugó partidos'));
  await store.deletePlayer(playerId);
  await store.deleteRoster(id);
  assert.equal(Object.keys(JSON.parse(mem.get('f7c-test-roster')).roster).length, 0);
});

test('pagos por organizador: mes, cobrador y veces anotado', () => {
  const matches = [
    { id: 'oct', date: '2026-10-22', time: '21:00' },
    { id: 'nov', date: '2026-11-05', time: '21:00' },
  ];
  const phone = '5491112345678';
  const players = [
    { matchId: 'oct', phone, waiting: false, paid: true, amount: 5000, receivedBy: 'Martín', addedBy: 'Gustavo' },
    { matchId: 'oct', phone, waiting: true, paid: true, amount: 5000, receivedBy: 'Gustavo', addedBy: 'Gustavo' },
    { matchId: 'nov', phone, waiting: false, paid: true, amount: 4000, addedBy: 'Martín' },
    { matchId: 'oct', phone: '5491100000000', paid: true, amount: 9000, receivedBy: 'Martín', addedBy: 'Lucía' },
  ];
  const all = paymentLedger({ phone, players, matches });
  assert.equal(all.total, 9000);
  assert.deepEqual(all.months.map((row) => row.text), ['Nov 2026: $4.000', 'Oct 2026: $5.000']);
  assert.deepEqual(all.byOrganizer.map((row) => [row.name, row.amount]), [['Martín', 5000], ['Sin especificar', 4000]]);
  const martin = paymentLedger({ phone, players, matches, organizer: 'martín' });
  assert.equal(martin.totalText, 'Pagó $5.000');
  assert.equal(martin.months.length, 1);
  const blank = paymentLedger({ phone, players, matches, organizer: 'Sin especificar' });
  assert.equal(blank.total, 4000);
  const signups = signupLedger({ phone, players });
  assert.deepEqual(signups.byOrganizer.map((row) => [row.name, row.count]), [['Gustavo', 2], ['Martín', 1]]);
  assert.equal(signupLedger({ phone, players, organizer: 'Gustavo' }).total, 2);
  const summary = paymentsSummary({
    players,
    roster: [{ name: 'Juan Pérez', phone }],
    organizer: 'Martín',
  });
  const juan = summary.find((row) => row.name === 'Juan Pérez');
  const otro = summary.find((row) => row.key === `p:${phoneKey('5491100000000')}`);
  assert.equal(juan.paidTotal, 5000);
  assert.equal(juan.signupTotal, 1);
  assert.equal(otro.paid[0].amount, 9000);
  assert.equal(otro.signups.length, 0);
  assert.equal(organizerSlug('Lucía'), 'lucia');
  assert.equal(sameOrganizer('Martín', 'martin'), true);
  assert.deepEqual(organizerNames([]), ['Gustavo', 'Martín']);
  assert.deepEqual(organizerNames([{ name: 'Lucía', createdAt: 2 }, { name: 'lucia', createdAt: 1 }]), ['lucia']);
});

test('organizadores demo: siembra Gustavo y Martín y no duplica', async () => {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  store.key = 'f7c-test-org';
  await store.init();
  const seeded = JSON.parse(mem.get('f7c-test-org')).organizers;
  assert.equal(seeded.gustavo.name, 'Gustavo');
  assert.equal(seeded.martin.name, 'Martín');
  const id = await store.addOrganizer(' Lucía ');
  assert.equal(id, 'lucia');
  await assert.rejects(() => store.addOrganizer('lucia'), /lista/);
  await assert.rejects(() => store.addOrganizer('LUCÍA'), /lista/);
  assert.equal(JSON.parse(mem.get('f7c-test-org')).organizers.lucia.name, 'Lucía');
});

test('anotarse solo: pendiente no ocupa cupo, la espera no resta y hay tope', async () => {
  assert.equal(occupiesSpot({ waiting: true }), false);
  assert.equal(occupiesSpot({ tentative: true, selfSignup: true }), true);
  assert.equal(occupiesSpot({ name: 'Ana' }), true);
  assert.equal(isSelfPending({ tentative: true, selfSignup: true }), true);
  assert.equal(isSelfPending({ tentative: true }), false);
  assert.equal(selfRowAction({ full: false }).action, 'join');
  assert.equal(selfRowAction({ full: true }).action, 'wait');
  assert.equal(selfRowAction({ player: { tentative: true, selfSignup: true }, organizerName: 'Gustavo Pérez' }).note, 'Esperando la confirmación de Gustavo...');
  assert.equal(selfRowAction({ player: { tentative: true, selfSignup: true } }).note, 'Esperando la confirmación...');
  assert.equal(selfRowAction({ player: { waiting: true } }).action, 'cancel');
  assert.equal(selfRowAction({ player: { waiting: true } }).note, 'En lista de espera');
  const kick = Date.parse('2026-10-19T21:00:00-03:00');
  const early = Date.parse('2026-10-19T13:00:00-03:00');
  const late = Date.parse('2026-10-19T18:00:00-03:00');
  assert.equal(selfRowAction({ player: { name: 'Ana' }, kickoff: kick, now: early }).note, 'Confirmado');
  assert.equal(selfRowAction({ player: { name: 'Ana' }, kickoff: kick, now: early }).status, 'confirmed');
  assert.equal(selfRowAction({ player: { name: 'Ana' }, kickoff: kick, now: early }).action, 'cancel');
  assert.equal(selfRowAction({ player: { name: 'Ana' }, kickoff: kick, now: late }).action, 'locked');
  assert.equal(signupRateDecision(null, 1000).count, 1);
  assert.equal(signupRateDecision({ windowStart: 1000, count: 5 }, 1000 + 10 * 60 * 1000).ok, false);
  assert.equal(signupRateDecision({ windowStart: 1000, count: 5 }, 1000 + 31 * 60 * 1000).ok, true);
  assert.equal(signupRateDecision({ windowStart: 1000, count: 2 }, 2000, 2, 30 * 60 * 1000).ok, false);
  assert.equal(signupRateDecision({ windowStart: 1000, count: 2 }, 2000, 2, 30 * 60 * 1000).error, 'Esperá un rato para volver a anotarte.');
  assert.equal(signupLimitFrom(null).maxMoves, 5);
  assert.equal(signupLimitFrom(null).windowMinutes, 30);
  assert.deepEqual(signupLimitFrom({ maxMoves: 2, windowMinutes: 10 }), { maxMoves: 2, windowMinutes: 10 });
  assert.equal(signupLimitFrom({ maxMoves: 0, windowMinutes: 2000 }).maxMoves, 5);
  assert.equal(signupLimitRecord({ maxMoves: '2', windowMinutes: '15' }).patch.windowMinutes, 15);
  assert.equal(signupLimitRecord({ maxMoves: '101', windowMinutes: '30' }).ok, false);
  assert.equal(matchOpenToRoster({ createdByUid: 'gus', cancelled: false }, { holders: ['gus'] }), true);
  assert.equal(matchOpenToRoster({ createdByUid: 'martin' }, { holders: ['gus'] }), false);
  const rows = selfSignupRows({
    person: { id: 'r1', holders: ['gus'], name: 'Ana' },
    matches: [
      { id: 'm1', date: '2026-10-19', time: '21:00', capacity: 14, createdByUid: 'gus' },
      { id: 'm2', date: '2026-10-20', time: '18:00', capacity: 14, createdByUid: 'martin' },
      { id: 'hide', date: '2026-10-19', time: '23:40', capacity: 14, createdByUid: 'gus', playerVisible: false },
    ],
    players: [],
    now: early,
  });
  assert.deepEqual(rows.map((row) => row.match.id), ['m1']);
  assert.equal(rows[0].action, 'join');
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  store.key = 'f7c-test-self';
  store.actor = { uid: 'gustavo', name: 'Gustavo' };
  await store.init();
  const rosterId = await store.addRoster({ name: 'Ana Sola', phone: '5491170001940' }, 'Gustavo');
  const open = await store.addMatch({ date: '2026-10-19', time: '21:00', capacity: 14 }, 'Gustavo');
  const full = await store.addMatch({ date: '2026-10-19', time: '18:00', capacity: 1 }, 'Gustavo');
  await store.addPlayer({ id: full, date: '2026-10-19', capacity: 1 }, { name: 'Ocupa Sola', phone: '5491170001941' }, 'Gustavo');
  const person = { id: rosterId, name: 'Ana Sola', phone: '5491170001940' };
  const pendingId = await store.selfJoin({ id: open, date: '2026-10-19', time: '21:00', capacity: 14 }, person, { waiting: false });
  const db = () => JSON.parse(mem.get('f7c-test-self'));
  assert.equal(db().players[pendingId].tentative, true);
  assert.equal(db().players[pendingId].selfSignup, true);
  assert.equal(db().players[pendingId].waiting, false);
  assert.ok(Object.values(db().log || {}).some((row) => row.type === 'se anotó' && row.actorName === 'Ana Sola' && row.detail === 'Pendiente de confirmación' && String(row.matchLabel || '').includes('21:00')));
  assert.equal(occupiesSpot(db().players[pendingId]), true);
  await store.confirmSelf(pendingId);
  assert.notEqual(db().players[pendingId].tentative, true);
  assert.ok(Object.values(db().log || {}).some((row) => row.type === 'aceptó' && row.actorName === 'Gustavo' && row.playerName === 'Ana Sola'));
  assert.equal(occupiesSpot({ ...db().players[pendingId], id: pendingId }), true);
  assert.ok(Object.values(db().signupPings || {}).some((row) => row.kind === 'confirmado' && row.playerId === pendingId && row.name === 'Ana Sola'));
  const told = confirmBannerText({ date: '2026-10-19', time: '21:00', place: 'Polideportivo Colegiales' });
  assert.equal(told, '¡Te confirmaron para el Lunes 19/10 21:00 en Polideportivo Colegiales!');
  assert.equal(confirmWhatsAppText('Ana', { date: '2026-10-19', time: '21:00', place: 'Polideportivo Colegiales' }), 'Hola Ana, quedaste confirmado para el Lunes 19/10 21:00 en Polideportivo Colegiales.');
  assert.equal(unseenConfirmations({
    rosterId: 'ficha',
    seenIds: [],
    matches: [{ id: 'm1', date: '2026-10-19' }],
    players: [
      { id: 'nuevo', rosterId: 'ficha', matchId: 'm1', selfSignup: true, tentative: false, waiting: false },
      { id: 'pendiente', rosterId: 'ficha', matchId: 'm1', selfSignup: true, tentative: true },
    ],
  }).map((row) => row.player.id).join(','), 'nuevo');
  assert.equal(unseenConfirmations({
    rosterId: 'ficha',
    seenIds: ['nuevo'],
    matches: [{ id: 'm1' }],
    players: [{ id: 'nuevo', rosterId: 'ficha', matchId: 'm1', selfSignup: true }],
  }).length, 0);
  const waitId = await store.selfJoin({ id: full, date: '2026-10-19', time: '18:00', capacity: 1 }, person, { waiting: true });
  assert.equal(db().players[waitId].waiting, true);
  assert.equal(db().players[waitId].selfSignup, true);
  await store.selfCancel(waitId, early);
  assert.equal(db().players[waitId], undefined);
  assert.ok(Object.values(db().log || {}).some((row) => row.type === 'se bajó' && row.actorName === 'Ana Sola'));
  assert.equal(Object.values(db().behavior || {}).some((row) => row.type === 'baja'), false);
  for (let i = 0; i < 2; i += 1) {
    const extra = await store.addMatch({ date: '2026-10-22', time: `1${i}:00`, capacity: 14 }, 'Gustavo');
    await store.selfJoin({ id: extra, date: '2026-10-22', time: `1${i}:00`, capacity: 14 }, person, {});
  }
  const blocked = await store.addMatch({ date: '2026-10-23', time: '12:00', capacity: 14 }, 'Gustavo');
  await assert.rejects(() => store.selfJoin({ id: blocked, date: '2026-10-23', time: '12:00', capacity: 14 }, person, {}), /rato/);
  const pings = Object.values(db().signupPings || {});
  assert.ok(pings.some((row) => row.kind === 'alta' && row.name === 'Ana Sola'));
  assert.ok(pings.some((row) => row.kind === 'baja' && row.name === 'Ana Sola'));
  const listed = pendingSelfSignups({
    uid: 'gustavo',
    matches: [
      { id: 'nuevo', date: '2026-10-19', time: '21:00', createdByUid: 'gustavo' },
      { id: 'viejo', date: '2026-10-18', time: '18:00', createdByUid: 'gustavo' },
    ],
    players: [
      { id: 'p2', name: 'Viejo', matchId: 'viejo', tentative: true, selfSignup: true, createdAt: 1 },
      { id: 'p1', name: 'Nuevo', matchId: 'nuevo', tentative: true, selfSignup: true, createdAt: 5 },
      { id: 'p3', name: 'Ajeno', matchId: 'nuevo', tentative: true, selfSignup: true, waiting: true, createdAt: 9 },
    ],
  });
  assert.deepEqual(listed.map((row) => row.player.name), ['Nuevo', 'Viejo']);
  assert.equal(classifySelfSignup(null, { selfSignup: true, tentative: true }), 'alta');
  assert.equal(classifySelfSignup(null, { selfSignup: true, waiting: true }), 'espera');
  assert.equal(classifySelfSignup({ tentative: true, selfSignup: true }, null), '');
  const copy = pushCopy('alta', { name: 'Ana' }, { id: 'm1', date: '2026-10-19', time: '21:00', venueName: 'Colegiales' }, 'futbol-partidos');
  assert.match(copy.body, /Ana se anotó y espera confirmación\. 19\/10 · 21:00 · Colegiales/);
  assert.equal(copy.url, 'https://gustavofarg-hash.github.io/partidos/#/a-confirmar');
  assert.equal(pushCopy('espera', { name: 'Ana' }, { id: 'm1', date: '2026-10-19', time: '21:00' }, 'futbol-partidos').url, 'https://gustavofarg-hash.github.io/partidos/#/partido/m1');
  assert.equal(pushCopy('baja', { name: 'Ana' }, { id: 'm1', date: '2026-10-19', time: '21:00' }).url, 'https://gustavofarg-hash.github.io/partidos/#/partido/m1');
  assert.equal(pushCopy('alta', { name: 'Ana' }, { id: 'm1', date: '2026-10-19', time: '21:00' }, 'mis-partidos-prueba').url, 'https://gustavofarg-hash.github.io/partidos/prueba/#/a-confirmar');
  const confirmedCopy = pushCopy('confirmado', { name: 'Ana', rosterId: 'fichaAna' }, { id: 'm1', date: '2026-10-19', time: '21:00', venueName: 'Polideportivo Colegiales' }, 'futbol-partidos');
  assert.equal(confirmedCopy.body, '¡Te confirmaron para el Lunes 19/10 21:00 en Polideportivo Colegiales!');
  // v298: el link del Autoservicio (sin token ni clave conocidos, solo la ficha).
  assert.equal(confirmedCopy.url, 'https://gustavofarg-hash.github.io/partidos/autoservicio/#/jugador/fichaAna');
  assert.equal(pushCopy('confirmado', { name: 'Ana', rosterId: 'fichaAna' }, { id: 'm1', date: '2026-10-19', time: '21:00' }, 'mis-partidos-prueba').url, 'https://gustavofarg-hash.github.io/partidos/prueba/autoservicio/#/jugador/fichaAna');
  const { noticeActions, actionDecision, pushFields } = require('../functions/logic.js');
  const alta = pushFields('alta', copy, { actionToken: 'a'.repeat(64), playerId: 'p1', tag: 't', project: 'futbol-partidos' });
  assert.equal(alta.decideUrl, 'https://southamerica-east1-futbol-partidos.cloudfunctions.net/decideSignup');
  const altaPrueba = pushFields('alta', copy, { actionToken: 'b'.repeat(64), playerId: 'p1', project: 'mis-partidos-prueba' });
  assert.equal(altaPrueba.decideUrl, 'https://southamerica-east1-mis-partidos-prueba.cloudfunctions.net/decideSignup');
  assert.equal(noticeActions(alta).map((row) => row.action).join(','), 'aceptar,rechazar');
  assert.deepEqual(noticeActions(pushFields('espera', copy, {})), []);
  assert.equal(actionDecision({ playerId: 'p1', used: false, expiresAt: 5000 }, { id: 'p1', tentative: true }, 'aceptar', 1000, 2).op, 'confirm');
  assert.equal(actionDecision({ playerId: 'p1', used: true, expiresAt: 5000 }, { id: 'p1', tentative: true }, 'aceptar', 1000, 2).status, 410);
  assert.equal(actionDecision({ playerId: 'p1', used: false, expiresAt: 5000 }, { id: 'p1', tentative: true }, 'rechazar', 1000, 0).op, 'delete');
  assert.equal(actionDecision({ playerId: 'p1', used: false, expiresAt: 5000 }, { id: 'p1', tentative: false }, 'aceptar', 1000, 2).status, 409);
  assert.deepEqual(organizerUids({ createdByUid: 'gus', adders: ['*'] }, ['otro']), ['gus']);
  assert.deepEqual(organizerUids({ createdByUid: 'gus' }, ['otro'], 'solo'), ['solo']);
  assert.deepEqual(organizerUids({}, ['titular']), ['titular']);
});

test('la ficha de confirmación junta solo los partidos de ese día', async () => {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  store.key = 'f7c-test-confirm-many';
  await store.init();
  const today = todayISO();
  const tomorrow = addDays(today, 1);
  const later = addDays(today, 3);
  const phone = '5491170001781';
  const first = await store.addMatch({ date: today, time: '20:00', capacity: 14 }, 'Gustavo');
  const same = await store.addMatch({ date: today, time: '18:30', capacity: 14 }, 'Gustavo');
  const second = await store.addMatch({ date: tomorrow, time: '21:00', capacity: 14 }, 'Gustavo');
  const third = await store.addMatch({ date: later, time: '19:00', capacity: 1 }, 'Gustavo');
  await store.addPlayer({ id: third, date: later, capacity: 1 }, { name: 'Ocupa Lugar', phone: '5491170001782' }, 'Gustavo');
  const ids = [];
  for (const match of [
    { id: first, date: today },
    { id: same, date: today },
    { id: second, date: tomorrow },
  ]) {
    ids.push(await store.addPlayer({ id: match.id, date: match.date, capacity: 14 }, { name: 'Ana López', phone }, 'Gustavo'));
  }
  ids.push(await store.addPlayer({ id: third, date: later, capacity: 1 }, { name: 'Ana López', phone }, 'Gustavo', { waiting: true }));
  const db = JSON.parse(mem.get('f7c-test-confirm-many'));
  const cards = ids.map((id) => db.confirmations[db.players[id].confirmToken]);
  assert.equal(cards[0].also.length, 2);
  assert.equal(cards[1].also.length, 2);
  assert.equal(cards[2].also, undefined);
  assert.equal(cards[3].also, undefined);
  assert.deepEqual(cards[0].also.map((slot) => slot.time), ['18:30', '20:00']);
  assert.ok(cards[0].also.every((slot) => slot.date === today));
  assert.equal(JSON.stringify(cards[0].also).includes('549'), false);
  assert.equal(cards[0].also.some((slot) => slot.playerId === ids[3]), false);
  assert.equal(cards[0].also.some((slot) => slot.date === tomorrow), false);
});

test('la ficha de confirmación no lleva teléfono', () => {
  const rec = confirmationRecord({
    playerId: 'p1',
    player: { matchId: '2026-10-22_2100', name: 'Juan Pérez', phone: '5491112345678', confirmed: 'si', confirmedAt: 5 },
    match: { id: '2026-10-22_2100', date: '2026-10-22', time: '21:00', note: 'Cancha 2' },
  });
  assert.equal('phone' in rec, false);
  assert.equal(JSON.stringify(rec).includes('549'), false);
  assert.equal(rec.playerId, 'p1');
  assert.equal(rec.name, 'Juan Pérez');
  assert.equal(rec.confirmed, 'si');
  assert.equal(rec.date, '2026-10-22');
});

test('en demo, cobrar no borra el sí de la ficha', async () => {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  store.key = 'f7c-test-confirm';
  await store.init();
  const mid = await store.addMatch({ date: '2026-10-20', time: '20:00', note: '' }, 'Gustavo');
  const pid = await store.addPlayer({ id: mid, date: '2026-10-20', capacity: 14 }, { name: 'Juan Pérez', phone: '5491112345678' }, 'Gustavo');
  const db = JSON.parse(mem.get('f7c-test-confirm'));
  const token = db.players[pid].confirmToken;
  db.confirmations[token].confirmed = 'si';
  db.confirmations[token].confirmedAt = 9;
  db.players[pid].confirmed = null;
  mem.set('f7c-test-confirm', JSON.stringify(db));
  let seen = null;
  store.subscribe((snap) => { seen = snap; });
  await store.setPayment(pid, { paid: true, amount: 5000, method: 'efectivo', receivedBy: 'Gustavo' }, 'Gustavo');
  const after = JSON.parse(mem.get('f7c-test-confirm'));
  assert.equal(after.confirmations[token].confirmed, 'si');
  assert.equal(after.confirmations[token].confirmedAt, 9);
  assert.equal(seen.players.find((p) => p.id === pid).confirmed, 'si');
});

test('el organizador no reescribe la respuesta al actualizar la ficha', () => {
  const idn = confirmationIdentity({
    playerId: 'p1',
    player: { matchId: '2026-10-20_2000', name: 'Juan Pérez', confirmed: null, confirmedAt: null, phone: '5491112345678' },
    match: { id: '2026-10-20_2000', date: '2026-10-20', time: '20:00', note: '' },
  });
  assert.equal('confirmed' in idn, false);
  assert.equal('confirmedAt' in idn, false);
  assert.equal('phone' in idn, false);
  assert.equal(idn.name, 'Juan Pérez');
  assert.equal(idn.date, '2026-10-20');
  assert.equal(idn.note, '');
  assert.equal(idn.cancelled, false);
  assert.equal(idn.notes, '');
  const cancelled = confirmationIdentity({
    playerId: 'p1',
    player: { matchId: 'm', name: 'Juan Pérez' },
    match: { id: 'm', date: '2026-10-20', time: '20:00', cancelled: true, notes: 'Lluvia' },
  });
  assert.equal(cancelled.cancelled, true);
  assert.equal(cancelled.notes, 'Lluvia');
  assert.equal('confirmed' in cancelled, false);
});

test('el sí de la ficha gana y un sí viejo no se borra si la ficha no contestó', () => {
  const players = [
    { id: 'a', confirmToken: 't-a', confirmed: null },
    { id: 'b', confirmToken: 't-b', confirmed: 'si' },
    { id: 'c', confirmToken: 't-c', confirmed: null },
  ];
  const cards = [
    { id: 't-a', playerId: 'a', confirmed: 'si', confirmedAt: 3 },
    { id: 'stale', playerId: 'b', confirmed: 'no' },
    { id: 't-b', playerId: 'b', confirmed: null },
    { id: 't-c', playerId: 'other', confirmed: 'no', confirmedAt: 4 },
  ];
  const out = overlayConfirmations(players, cards);
  assert.equal(out[0].confirmed, 'si');
  assert.equal(out[0].confirmedAt, 3);
  assert.equal(out[1].confirmed, 'si');
  assert.equal(out[2].confirmed, 'no');
  assert.equal(out[2].confirmedAt, 4);
});

test('tamaño de texto: cuatro pasos menos que 16px, y lo viejo sigue', () => {
  assert.deepEqual(TEXT_SIZES.map((s) => s.label), ['8 px', '10 px', '12 px', '14 px', '16 px', '18 px (normal)', '20 px', '22 px', '24 px']);
  assert.deepEqual(TEXT_SIZES.map((s) => s.px), [8, 10, 12, 14, 16, 18, 20, 22, 24]);
  assert.equal(TEXT_SIZES[TEXT_SIZE_DEFAULT].label, '18 px (normal)');
  assert.equal(TEXT_SIZES[TEXT_SIZE_DEFAULT].px, 18);
  assert.equal(TEXT_SIZES[0].px, 8);
  assert.equal(TEXT_SIZES[4].px, 16);
  for (let i = 1; i < TEXT_SIZES.length; i += 1) assert.equal(TEXT_SIZES[i].px - TEXT_SIZES[i - 1].px, 2);
  assert.equal(textSizeIndex(null), TEXT_SIZE_DEFAULT);
  assert.equal(textSizeIndex('0'), 0);
  assert.equal(textSizeIndex('8'), 8);
  assert.equal(textSizeIndex('9'), TEXT_SIZE_DEFAULT);
  assert.equal(textSizeIndex('-1'), TEXT_SIZE_DEFAULT);
  assert.equal(indexFromStored('0'), 4);
  assert.equal(indexFromStored('1'), TEXT_SIZE_DEFAULT);
  assert.equal(indexFromStored('4'), 8);
  assert.equal(indexFromStored('8'), 0);
  assert.equal(indexFromStored('16'), 4);
  assert.equal(indexFromStored('24'), 8);
  assert.equal(indexFromStored('9'), TEXT_SIZE_DEFAULT);
  assert.equal(indexFromStored(null), TEXT_SIZE_DEFAULT);
  const box = new Map();
  const storage = {
    getItem: (key) => (box.has(key) ? box.get(key) : null),
    setItem: (key, value) => box.set(key, String(value)),
  };
  storage.setItem('f7c-text-size', '1');
  assert.equal(TEXT_SIZES[readTextSize(storage)].px, 18);
  assert.equal(stepTextSize(-1, storage), 4);
  assert.equal(storage.getItem('f7c-text-size'), '16');
  assert.equal(stepTextSize(-4, storage), 0);
  assert.equal(TEXT_SIZES[readTextSize(storage)].px, 8);
  assert.equal(storage.getItem('f7c-text-size'), '8');
  assert.equal(stepTextSize(-1, storage), 0);
  assert.equal(stepTextSize(1, storage), 1);
  assert.equal(storage.getItem('f7c-text-size'), '10');
});

test('el placeholder no habilita al admin y el mail se compara sin mayúsculas', () => {
  assert.equal(adminEmailConfigured('TU_EMAIL_ADMIN'), false);
  assert.equal(adminEmailConfigured(''), false);
  assert.equal(sameAdminEmail('gustavo@ejemplo.com', 'TU_EMAIL_ADMIN'), false);
  assert.equal(sameAdminEmail('Gustavo@Ejemplo.com', 'gustavo@ejemplo.com'), true);
  assert.equal(sameAdminEmail('otro@ejemplo.com', 'gustavo@ejemplo.com'), false);
  assert.equal(sameAdminEmail('Gustavof.Arg@gmail.com'), true);
  assert.equal(sameAdminEmail('otro@gmail.com'), false);
});

test('demo: login, alta de organizador, desactivar y borrar', () => {
  const db = seedDemoAuth(emptyAuthDb());
  assert.equal(loginDemo(db, 'gustavo@demo.local', 'no-es').ok, false);
  const admin = loginDemo(db, 'Gustavo@demo.local', 'demo-gustavo');
  assert.equal(admin.ok, true);
  assert.equal(admin.session.role, 'admin');
  assert.equal(admin.session.name, 'Gustavo');
  assert.equal(admin.session.password, undefined);
  const created = createOrganizerDemo(db, admin.session, { name: 'Lucía', email: 'Lucia@demo.local', password: 'secreto', role: 'admin' });
  assert.equal(created.ok, true);
  assert.equal(db.users[created.uid].role, 'organizer');
  assert.equal(createOrganizerDemo(db, admin.session, { name: 'Otra', email: 'lucia@demo.local', password: 'secreto2' }).ok, false);
  const martin = loginDemo(db, 'martin@demo.local', 'demo-martin').session;
  assert.match(createOrganizerDemo(db, martin, { name: 'X', email: 'x@demo.local', password: 'secreto' }).error, /administrador/);
  assert.equal(setOrganizerActiveDemo(db, admin.session, created.uid, false).ok, true);
  assert.equal(loginDemo(db, 'lucia@demo.local', 'secreto').error, 'Esta cuenta está desactivada.');
  assert.equal(deleteOrganizerDemo(db, martin, created.uid).ok, false);
  assert.equal(deleteOrganizerDemo(db, admin.session, 'gustavo').ok, false);
  assert.equal(deleteOrganizerDemo(db, admin.session, created.uid).ok, true);
  assert.equal(loginDemo(db, 'lucia@demo.local', 'secreto').ok, false);
  assert.equal(loginDemo(db, 'martin@demo.local', 'demo-martin').session.role, 'organizer');
});

test('la deuda es el precio menos lo cobrado, sin gratis ni cancelados', () => {
  const prices = { matchPrice: 5000, promo2Price: 9000, promo3Price: 12000 };
  const person = { id: 'ros-deuda', name: 'Deuda Díaz', phone: '5491100001111' };
  const matches = [
    { id: 'corto', date: '2026-10-18', time: '20:00', price: 5000 },
    { id: 'pend', date: '2026-11-02', time: '21:00', price: 8000 },
    { id: 'saldado', date: '2026-10-20', time: '19:30', price: 5000 },
    { id: 'gratis', date: '2026-11-04', time: '21:00', price: 5000 },
    { id: 'cancel', date: '2026-11-05', time: '19:00', price: 5000, cancelled: true },
    { id: 'espera', date: '2026-11-06', time: '18:00', price: 5000 },
    { id: 'viejo', date: '2026-09-01', time: '21:00' },
    { id: 'otro', date: '2026-10-22', time: '21:00', price: 5000 },
  ];
  const players = [
    { matchId: 'corto', rosterId: 'ros-deuda', name: 'Deuda Díaz', phone: '5491100001111', paid: true, amount: 2000, cash: 2000, transfer: 0, pendingTransfer: 1500 },
    { matchId: 'pend', rosterId: 'ros-deuda', name: 'Deuda Díaz', phone: '5491100001111', paid: false, cash: 0, transfer: 0, pendingTransfer: 8000 },
    { matchId: 'saldado', rosterId: 'ros-deuda', name: 'Deuda Díaz', phone: '5491100001111', paid: true, amount: 5000, method: 'efectivo' },
    { matchId: 'gratis', rosterId: 'ros-deuda', name: 'Deuda Díaz', phone: '5491100001111', freePlay: true, paid: true },
    { matchId: 'cancel', rosterId: 'ros-deuda', name: 'Deuda Díaz', phone: '5491100001111' },
    { matchId: 'espera', rosterId: 'ros-deuda', name: 'Deuda Díaz', phone: '5491100001111', waiting: true },
    { matchId: 'viejo', rosterId: 'ros-deuda', name: 'Deuda Díaz', phone: '5491100001111', paid: true, amount: 2000, method: 'transferencia' },
    { matchId: 'otro', name: 'Otro', phone: '5491199999999' },
  ];
  const debt = playerDebt({ person, players, matches, prices });
  assert.equal(debt.total, 14000);
  assert.equal(debt.text, 'Debe en total: $14.000');
  assert.deepEqual(debt.rows.map((row) => row.text), [
    '01/09/2026 · 21hs · $3.000',
    '18/10/2026 · 20hs · $3.000',
    '02/11/2026 · 21hs · $8.000',
  ]);
  assert.equal(playerDebt({ person, players: players.filter((p) => p.matchId === 'saldado'), matches, prices }).text, '');
  const promoMatches = [
    { id: 'p-a', date: '2026-10-22', time: '19:00' },
    { id: 'p-b', date: '2026-10-22', time: '21:00' },
  ];
  const promoPlayers = [
    { id: 'pa', matchId: 'p-a', name: 'Promo Ana', phone: '5491111111111', addedBy: 'Gustavo', addedByUid: 'g' },
    { id: 'pb', matchId: 'p-b', name: 'Promo Ana', phone: '5491111111111', addedBy: 'Gustavo', addedByUid: 'g' },
  ];
  const promoDebt = playerDebt({ person: { name: 'Promo Ana', phone: '5491111111111' }, players: promoPlayers, matches: promoMatches, prices });
  assert.equal(promoDebt.total, 9000);
  assert.deepEqual(promoDebt.rows.map((row) => row.owed), [4500, 4500]);
  assert.deepEqual(promoDebt.rows.map((row) => row.playerId), ['pa', 'pb']);
  const day = [
    { id: 'a', date: '2026-10-18', time: '21:00', price: 5000 },
    { id: 'b', date: '2026-10-18', time: '19:00', price: 5000 },
    { id: 'c', date: '2026-10-18', time: '18:00', price: 5000, cancelled: true },
  ];
  const rows = [
    { id: 'ana', matchId: 'a', name: 'Ana Debe', addedBy: 'Gustavo', addedByUid: 'g' },
    { id: 'beto', matchId: 'a', name: 'Beto Mitad', addedBy: 'Gustavo', addedByUid: 'g', paid: true, amount: 2000, cash: 2000, transfer: 0 },
    { id: 'ajeno', matchId: 'a', name: 'De Martín', addedBy: 'Martín', addedByUid: 'm' },
    { id: 'espera', matchId: 'a', name: 'Espera Fuera', addedBy: 'Gustavo', waiting: true },
    { id: 'gratis', matchId: 'a', name: 'Gratis', addedBy: 'Gustavo', freePlay: true, paid: true },
    { id: 'promo-a', matchId: 'a', name: 'Promo', phone: '5491100009999', addedBy: 'Gustavo', addedByUid: 'g' },
    { id: 'promo-b', matchId: 'b', name: 'Promo', phone: '5491100009999', addedBy: 'Gustavo', addedByUid: 'g', paid: true, amount: 2000, cash: 2000, transfer: 0 },
    { id: 'cancelado', matchId: 'c', name: 'Cancelado', addedBy: 'Gustavo' },
  ];
  const mine = organizerMatchDebt({ match: day[0], players: rows, matches: day, prices, organizer: { uid: 'g', name: 'Gustavo' } });
  assert.equal(mine.total, 12500);
  assert.deepEqual(mine.rows.map((row) => [row.name, row.owed]), [['Ana Debe', 5000], ['Promo', 4500], ['Beto Mitad', 3000]]);
  assert.equal(addedByOrganizer(rows[2], { uid: 'g', name: 'Gustavo' }), false);
  const other = organizerMatchDebt({ match: day[1], players: rows, matches: day, prices, organizer: 'Gustavo' });
  assert.equal(other.total, 2500);
  assert.equal(other.rows[0].owed, 2500);
  assert.equal(organizerMatchDebt({ match: day[2], players: rows, matches: day, prices, organizer: 'Gustavo' }).total, 0);
  assert.equal(amountOwed(rows[1], { players: rows, matches: day, prices }), 3000);
  const switched = [
    { id: 'mio', matchId: 'a', name: 'Anotó Martín', addedBy: 'Martín', addedByUid: 'm', signedUpWith: 'g', signedUpWithName: 'Gustavo' },
    { id: 'suyo', matchId: 'a', name: 'Anotó Gustavo', addedBy: 'Gustavo', addedByUid: 'g', signedUpWith: 'm', signedUpWithName: 'Martín' },
    { id: 'viejo', matchId: 'a', name: 'Sin se anotó', addedBy: 'Gustavo', addedByUid: 'g' },
  ];
  const gustavo = { uid: 'g', name: 'Gustavo' };
  assert.equal(owesOrganizer(switched[0], gustavo), true);
  assert.equal(owesOrganizer(switched[1], gustavo), false);
  assert.equal(owesOrganizer(switched[2], gustavo), true);
  const owned = organizerMatchDebt({ match: day[0], players: switched, matches: day, prices, organizer: gustavo });
  assert.deepEqual(owned.rows.map((row) => row.name), ['Anotó Martín', 'Sin se anotó']);
  assert.equal(owned.total, 10000);
  const mineDebt = playerDebt({
    person: { name: 'Anotó Martín' },
    players: switched,
    matches: day,
    prices,
    organizer: gustavo,
  });
  assert.equal(mineDebt.total, 5000);
  assert.equal(playerDebt({ person: { name: 'Anotó Gustavo' }, players: switched, matches: day, prices, organizer: gustavo }).total, 0);
});

test('el saldo a favor es del jugador con ese organizador', async () => {
  assert.equal(creditDocId('', 'gustavo'), '');
  assert.equal(creditDocId('p:abc', 'gustavo'), 'gustavo__p:abc');
  assert.equal(nextCredit(0, 0).ok, false);
  assert.equal(nextCredit(1000, -1500).error, 'No alcanza el saldo a favor.');
  assert.equal(nextCredit(1000, 500).amount, 1500);
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  store.setActor({ uid: 'gustavo', name: 'Gustavo', role: 'admin' });
  await store.adjustCredit({ personKey: 'p:ana', organizerUid: 'gustavo', organizerName: 'Gustavo', name: 'Ana', delta: 2000 }, 'Gustavo');
  await store.adjustCredit({ personKey: 'p:ana', organizerUid: 'martin', organizerName: 'Martín', name: 'Ana', delta: 700 }, 'Martín');
  await store.adjustCredit({ personKey: 'n:otro', organizerUid: 'gustavo', organizerName: 'Gustavo', name: 'Otro', delta: 300 }, 'Gustavo');
  let seen = [];
  store.subscribe((view) => { seen = view.credits; });
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(creditBalance(seen, 'p:ana', 'gustavo'), 2000);
  assert.equal(creditBalance(seen, 'p:ana', 'martin'), 700);
  assert.equal(creditBalance(seen, 'n:otro', 'gustavo'), 300);
  assert.deepEqual(creditBalances(seen, 'p:ana').map((row) => row.organizerName), ['Gustavo', 'Martín']);
  assert.equal(creditLine({ organizerName: 'Gustavo', amount: 2000 }), 'Saldo a favor con Gustavo: $2.000');
  const realMatch = { viewers: ['*'], adders: ['OLD_FIREBASE_UID'], createdByUid: 'OLD_FIREBASE_UID' };
  const gus = { uid: 'k7xQ2mN9pL4sT8vW1aB3', name: 'Gus', role: 'admin' };
  const martin = { uid: 'martin', name: 'Martín', role: 'organizer' };
  assert.equal(canAdd(realMatch, gus.uid), false);
  assert.equal(canAdd(realMatch, martin.uid), false);
  assert.equal(canOfferCredit(gus), true);
  assert.equal(canOfferCredit(martin), true);
  assert.equal(canOfferCredit({ uid: '', name: '', role: '' }), false);
  assert.equal(creditPanelRows([], 'p:ana', gus)[0].amount, 0);
  assert.equal(creditPanelRows([], 'p:ana', gus)[0].organizerName, 'Gus');
  const summed = creditPanelRows([
    { personKey: 'p:ana', organizerUid: 'martin', organizerName: 'Martín', amount: 700 },
    { personKey: 'r:ana', organizerUid: 'martin', organizerName: 'Martín', amount: 300 },
    { personKey: 'p:ana', organizerUid: gus.uid, organizerName: 'Gus', amount: 2000 },
  ], ['p:ana', 'r:ana'], gus);
  assert.equal(summed[0].organizerUid, gus.uid);
  assert.equal(summed[0].amount, 2000);
  assert.equal(summed.find((row) => row.organizerUid === 'martin').amount, 1000);
  await store.adjustCredit({ personKey: 'p:ana', organizerUid: 'gustavo', organizerName: 'Gustavo', name: 'Ana', delta: -2000 }, 'Gustavo');
  const left = JSON.parse(mem.get(store.key)).credits;
  assert.equal(Object.values(left).some((row) => row.personKey === 'p:ana' && row.organizerUid === 'gustavo'), false);
  const host = { id: 'h', name: 'Vinicio', phoneKey: 'aa'.repeat(32), hasPhone: true };
  const guest = { id: 'g', name: 'Invitado 1', invitedBy: 'h', matchId: 'a' };
  const otherHost = { id: 'e', name: 'Ernesto', phoneKey: 'bb'.repeat(32), hasPhone: true };
  const otherGuest = { id: 'g2', name: 'Invitado 1', invitedBy: 'e', matchId: 'a' };
  const players = [host, guest, otherHost, otherGuest];
  const matches = [{ id: 'a', date: '2026-10-30', time: '21:00' }];
  const debt = playerDebt({
    players, matches, prices: null, key: personKey(guest, players),
  });
  assert.equal(debt.total, 5000);
  assert.equal(playerDebt({ players, matches, prices: null, key: personKey(otherGuest, players) }).rows.length, 1);
  assert.notEqual(personKey(guest, players), personKey(otherGuest, players));
});

test('cargar crédito cancela primero la deuda más vieja y el sobrante queda de saldo', () => {
  const debts = [
    { id: 'a', date: '2026-10-01', owed: 5000, label: '01/10/2026 21hs' },
    { id: 'b', date: '2026-10-08', owed: 5000, label: '08/10/2026 20hs' },
  ];
  const partial = creditAgainstDebts(8000, debts);
  assert.equal(partial.ok, true);
  assert.deepEqual(partial.rows.map((row) => row.credit), [5000, 3000]);
  assert.equal(partial.leftover, 0);
  assert.equal(creditLoadSummary(partial), 'Se aplicó $5.000 a 01/10/2026 21hs y $3.000 a 08/10/2026 20hs.');
  const extra = creditAgainstDebts(12000, debts);
  assert.deepEqual(extra.rows.map((row) => row.credit), [5000, 5000]);
  assert.equal(extra.leftover, 2000);
  assert.match(creditLoadSummary(extra, 'Gustavo'), /Queda como crédito con Gustavo: \$2\.000\./);
  const none = creditAgainstDebts(4000, []);
  assert.equal(none.rows.length, 0);
  assert.equal(none.leftover, 4000);
  assert.equal(creditLoadSummary(none, 'Gustavo'), 'Quedó como crédito con Gustavo: $4.000.');
  assert.equal(creditAgainstDebts(0, debts).ok, false);
  // Una deuda de otro organizador no entra en la lista: el llamador la filtra.
  const onlyMine = creditAgainstDebts(5000, [debts[1]]);
  assert.equal(onlyMine.rows.length, 1);
  assert.equal(onlyMine.rows[0].id, 'b');
  assert.equal(onlyMine.leftover, 0);
});

test('descontar del crédito paga al organizador logueado y baja la deuda', () => {
  const rec = paymentRecord({
    paid: true, split: true, cash: 0, transfer: 0, pendingTransfer: 0, fromCredit: 2000, creditTo: 'Gustavo',
  }, 'Gustavo', 5);
  assert.equal(rec.ok, true);
  assert.equal(rec.patch.method, 'credito');
  assert.equal(rec.patch.amount, 2000);
  assert.equal(rec.patch.fromCredit, 2000);
  assert.equal(rec.patch.creditTo, 'Gustavo');
  assert.equal(rec.patch.cashTo, null);
  const player = { ...rec.patch, matchId: 'a', waiting: false };
  const owed = amountOwed(player, {
    players: [player],
    matches: [{ id: 'a', date: '2026-10-01', time: '21:00' }],
    prices: { matchPrice: 5000 },
  });
  assert.equal(owed, 3000);
  assert.match(paymentStatusText(player), /Pagó \$2\.000 · Crédito/);
  assert.match(paymentStatusText(player), /cobró Gustavo/);
  const short = paymentRecord({ paid: true, split: true, fromCredit: 5000, creditTo: 'Gustavo' }, 'Martín', 6);
  assert.equal(short.patch.creditTo, 'Gustavo');
  assert.equal(paymentRecord({ paid: true, split: true, fromCredit: -1 }, 'Gustavo', 7).ok, false);
});

test('Mis y totales por organizador', () => {
  const players = [
    { addedBy: 'Gustavo', paid: true, amount: 5000, receivedBy: 'Martín' },
    { addedBy: 'Martín', paid: false, amount: null, receivedBy: null },
    { addedBy: 'Gustavo', paid: true, amount: 1000, receivedBy: '' },
  ];
  const mine = mineSummary(players, 'martín');
  assert.equal(mine.added, 1);
  assert.equal(mine.amount, 5000);
  assert.equal(mine.text, 'Anotaste 1 · Cobraste $5.000');
  const totals = organizerTotals(players);
  assert.equal(totals.find((row) => row.name === 'Martín').collected, 5000);
  assert.equal(totals.find((row) => row.name === 'Martín').added, 1);
  assert.equal(totals.find((row) => row.name === 'Gustavo').added, 2);
  assert.equal(totals.find((row) => row.name === 'Sin especificar').collected, 1000);
});

test('cada parte del pago va a su organizador', () => {
  const now = 1_700_000_000_000;
  const legacy = { paid: true, amount: 5000, method: 'transferencia', receivedBy: 'Martín' };
  assert.deepEqual(paymentShares(legacy).map((share) => [share.kind, share.name, share.amount]), [['transfer', 'Martín', 5000]]);
  const directed = paymentRecord({
    paid: true, cash: 2000, transfer: 3000, pendingTransfer: 800,
    cashTo: 'Gustavo', transferTo: 'Martín', pendingTo: 'Lucía',
  }, 'Gustavo', now);
  assert.equal(directed.ok, true);
  assert.equal(directed.patch.receivedBy, null);
  assert.equal(directed.patch.cashTo, 'Gustavo');
  assert.equal(directed.patch.transferTo, 'Martín');
  assert.equal(directed.patch.pendingTo, 'Lucía');
  assert.match(paymentStatusText(directed.patch), /Efectivo \$2\.000 · cobró Gustavo/);
  assert.match(paymentStatusText(directed.patch), /Transferencia \$3\.000 · cobró Martín/);
  assert.match(pendingStatusText(directed.patch), /Transfiere después \$800 · a Lucía/);
  const players = [directed.patch];
  assert.equal(organizerTotals(players).find((row) => row.name === 'Gustavo').collected, 2000);
  assert.equal(organizerTotals(players).find((row) => row.name === 'Martín').collected, 3000);
  assert.equal(organizerTotals(players).find((row) => row.name === 'Lucía').pending, 800);
  assert.equal(mineSummary(players, 'Martín').amount, 3000);
  assert.equal(mineSummary(players, 'Lucía').pending, 800);
  const same = receivePendingTransfer({ ...directed.patch, pendingTo: 'Martín' }, 'Rita', now + 3);
  assert.equal(same.patch.transfer, 3800);
  assert.equal(same.patch.transferTo, 'Martín');
  assert.equal(same.patch.transferParts, null);
  assert.equal(same.patch.pendingTransfer, null);
  assert.equal(same.patch.cashTo, 'Gustavo');
  assert.equal(same.patch.receivedBy, null);
  assert.equal(same.patch.transferReceivedBy, 'Rita');
  const split = receivePendingTransfer(directed.patch, 'Rita', now + 4);
  assert.equal(split.patch.transfer, 3800);
  assert.equal(split.patch.transferTo, null);
  assert.deepEqual(split.patch.transferParts, [{ to: 'Martín', amount: 3000 }, { to: 'Lucía', amount: 800 }]);
  assert.equal(split.patch.cash, 2000);
  assert.equal(split.patch.receivedBy, null);
});

test('los desplegables salen de la colección y solo caen al config si está vacía o no se lee', () => {
  assert.deepEqual(organizerChoices([]), ['Gustavo', 'Martín']);
  assert.deepEqual(organizerChoices([{ name: 'Lucía', createdAt: 1 }], { unreadable: true }), ['Gustavo', 'Martín']);
  assert.deepEqual(organizerChoices([{ name: 'Lucía', createdAt: 1 }]), ['Lucía']);
  assert.deepEqual(organizerChoices([{ name: 'Lucía', createdAt: 1 }], { extra: ['Rita', 'Lucía'] }), ['Lucía', 'Rita']);
  assert.deepEqual(organizerChoices([], { extra: ['Viejo'] }), ['Gustavo', 'Martín', 'Viejo']);
});

test('precios: defaults, enteros y promos del mismo día', () => {
  assert.deepEqual(normalizePrices(null), { matchPrice: 5000, promo2Price: 9000, promo3Price: 12000 });
  assert.deepEqual(normalizePrices({ matchPrice: 1.5, promo2Price: -4, promo3Price: 7000 }), { matchPrice: 5000, promo2Price: 9000, promo3Price: 7000 });
  assert.equal(parsePriceInput('5.000').amount, 5000);
  assert.equal(parsePriceInput('5000').amount, 5000);
  assert.equal(parsePriceInput('5.000,50').ok, false);
  assert.equal(parsePriceInput('-1').ok, false);
  assert.equal(priceOfMatch({ price: 7500 }, { matchPrice: 5000 }), 7500);
  assert.equal(priceOfMatch({}, { matchPrice: 6000 }), 6000);
  assert.equal(priceOfMatch({ price: 1.5 }, null), 5000);
  assert.equal(priceOfMatch({ price: 0 }, { matchPrice: 5000 }), 0);
  assert.deepEqual(splitEven(9000, 2), [4500, 4500]);
  assert.deepEqual(splitEven(9001, 2), [4501, 4500]);
  assert.deepEqual(splitPaymentAcross({ cash: 9001, transfer: 100, pending: 0 }, 2), [
    { cash: 4501, transfer: 50, pending: 0, credit: 0 },
    { cash: 4500, transfer: 50, pending: 0, credit: 0 },
  ]);
  const matches = [
    { id: 'a', date: '2026-10-22', time: '19:00', startsAt: 1 },
    { id: 'b', date: '2026-10-22', time: '21:00', startsAt: 2 },
    { id: 'c', date: '2026-10-22', time: '22:00', startsAt: 3 },
    { id: 'd', date: '2026-10-23', time: '19:00', startsAt: 4 },
    { id: 'e', date: '2026-10-22', time: '18:00', startsAt: 0 },
  ];
  const phone = '5491111111111';
  const players = [
    { id: 'p1', matchId: 'a', phone, waiting: false },
    { id: 'p2', matchId: 'b', phone, waiting: false },
    { id: 'wait', matchId: 'c', phone, waiting: true },
    { id: 'other', matchId: 'e', phone: '5491122222222', waiting: false },
    { id: 'next', matchId: 'd', phone, waiting: false },
  ];
  const two = promoForPlayer({ player: players[0], players, matches, prices: null });
  assert.equal(two.count, 2);
  assert.equal(two.total, 9000);
  assert.equal(two.share, 4500);
  assert.equal(two.label, 'Promo 2 partidos por $9.000');
  assert.equal(promoForPlayer({ player: players[2], players, matches, prices: null }), null);
  assert.equal(promoForPlayer({ player: players[4], players, matches, prices: null }), null);
  const rosterPlayers = [
    { id: 'r1', matchId: 'a', phone: '', rosterId: 'ros1', waiting: false },
    { id: 'r2', matchId: 'b', phone: '', rosterId: 'ros1', waiting: false },
  ];
  assert.equal(playerPromoKey(rosterPlayers[0]), 'r:ros1');
  assert.equal(promoForPlayer({ player: rosterPlayers[0], players: rosterPlayers, matches, prices: null }).label, 'Promo 2 partidos por $9.000');
  assert.equal(playerPromoKey({ phone: '', name: 'Solo' }), 'n:solo');
  const named = [
    { id: 'n1', matchId: 'a', phone: '', name: 'Ciro Díaz', waiting: false },
    { id: 'n2', matchId: 'b', phone: '', name: 'Ciro Díaz', waiting: false },
  ];
  assert.equal(promoForPlayer({ player: named[0], players: named, matches, prices: null }).label, 'Promo 2 partidos por $9.000');
  assert.equal(promoForPlayer({ player: { id: 'x', matchId: 'a', phone: '' }, players: [{ id: 'x', matchId: 'a', phone: '' }, { id: 'y', matchId: 'b', phone: '' }], matches, prices: null }), null);
  const fourPlayers = ['e', 'a', 'b', 'c'].map((id, i) => ({ id: `f${i}`, matchId: id, phone, waiting: false }));
  const four = promoForPlayer({ player: fourPlayers[0], players: fourPlayers, matches, prices: null });
  assert.equal(four.count, 4);
  assert.equal(four.total, 17000);
  assert.equal(four.label, 'Promo 3 partidos por $12.000');
  assert.equal(four.shares.reduce((sum, n) => sum + n, 0), 17000);
  assert.equal(promoOffer(3, { matchPrice: 4000, promo2Price: 7000, promo3Price: 10000 }).label, 'Promo 3 partidos por $10.000');
  assert.equal(promoOffer(3, { matchPrice: 4000, promo2Price: 7000, promo3Price: 10000 }).total, 10000);
  const freeDay = [
    { id: 'g1', matchId: 'a', phone, waiting: false, freePlay: true, paid: true },
    { id: 'g2', matchId: 'b', phone, waiting: false },
  ];
  assert.equal(promoForPlayer({ player: freeDay[1], players: freeDay, matches, prices: null }), null);
  assert.equal(promoForPlayer({ player: freeDay[0], players: freeDay, matches, prices: null }), null);
  const threeFree = [
    { id: 'h1', matchId: 'a', phone, waiting: false, freePlay: true, paid: true },
    { id: 'h2', matchId: 'b', phone, waiting: false },
    { id: 'h3', matchId: 'c', phone, waiting: false },
  ];
  const promoTwo = promoForPlayer({ player: threeFree[1], players: threeFree, matches, prices: null });
  assert.equal(promoTwo.count, 2);
  assert.equal(promoTwo.total, 9000);
  assert.equal(promoTwo.share, 4500);
  const paidPair = [
    { id: 'i1', matchId: 'a', phone, waiting: false, paid: true, split: true, cash: 4500, transfer: 0, fromCredit: 0, cashTo: 'Gustavo' },
    { id: 'i2', matchId: 'b', phone, waiting: false, paid: true, split: true, cash: 4500, transfer: 0, fromCredit: 0, cashTo: 'Gustavo' },
  ];
  const refund = promoRefundAfterFree({ player: paidPair[1], players: paidPair, matches, prices: null });
  assert.equal(refund.newDue, 5000);
  assert.equal(refund.received, 9000);
  assert.deepEqual(refund.credits, [{ name: 'Gustavo', amount: 4000 }]);
  assert.equal(refund.payments.length, 1);
  assert.equal(refund.payments[0].playerId, 'i1');
  assert.equal(refund.payments[0].cash, 5000);
  assert.equal(refund.payments[0].cashTo, 'Gustavo');
  const mixed = [
    { id: 'j1', matchId: 'a', phone, waiting: false, paid: true, split: true, cash: 4500, cashTo: 'Gustavo', transfer: 0, fromCredit: 0 },
    { id: 'j2', matchId: 'b', phone, waiting: false, paid: true, split: true, cash: 0, transfer: 4500, transferTo: 'Martín', fromCredit: 0 },
  ];
  const mixedRefund = promoRefundAfterFree({ player: mixed[1], players: mixed, matches, prices: null });
  assert.equal(mixedRefund.payments[0].cash, 4500);
  assert.equal(mixedRefund.payments[0].transfer, 500);
  assert.equal(mixedRefund.payments[0].transferTo, 'Martín');
  assert.deepEqual(mixedRefund.credits, [{ name: 'Martín', amount: 4000 }]);
  const pricey = [
    { id: 'a', date: '2026-10-30', time: '18:00', startsAt: 1, price: 8000 },
    { id: 'b', date: '2026-10-30', time: '21:00', startsAt: 2, price: 8000 },
  ];
  const settings = { matchPrice: 5000, promo2Price: 9000, promo3Price: 12000 };
  const fromSettings = promoRefundAfterFree({ player: paidPair[1], players: paidPair, matches: pricey, prices: settings });
  assert.equal(fromSettings.newDue, 5000);
  assert.equal(fromSettings.payments[0].cash, 5000);
  assert.deepEqual(fromSettings.credits, [{ name: 'Gustavo', amount: 4000 }]);
  const customSettings = { matchPrice: 6000, promo2Price: 9000, promo3Price: 12000 };
  const fromCustom = promoRefundAfterFree({ player: paidPair[1], players: paidPair, matches: pricey, prices: customSettings });
  assert.equal(fromCustom.newDue, 6000);
  assert.equal(fromCustom.credits[0].amount, 3000);
});

test('un partido cancelado no cuenta para la promo del día', () => {
  const prices = { matchPrice: 5000, promo2Price: 9000, promo3Price: 12000 };
  const phone = '5491100004242';
  const threeMatches = [
    { id: 'a', date: '2026-11-06', time: '18:00' },
    { id: 'b', date: '2026-11-06', time: '19:30' },
    { id: 'c', date: '2026-11-06', time: '21:00', cancelled: true },
  ];
  const three = ['a', 'b', 'c'].map((id, i) => ({ id: `p${i}`, matchId: id, phone, name: 'Promo', waiting: false }));
  const promoTwo = promoForPlayer({ player: three[0], players: three, matches: threeMatches, prices });
  assert.equal(promoTwo.label, 'Promo 2 partidos por $9.000');
  assert.equal(promoTwo.total, 9000);
  assert.equal(promoTwo.share, 4500);
  assert.equal(promoForPlayer({ player: three[2], players: three, matches: threeMatches, prices }), null);
  assert.equal(amountOwed(three[0], { players: three, matches: threeMatches, prices }), 4500);
  assert.equal(amountOwed(three[2], { players: three, matches: threeMatches, prices }), 0);
  const pair = [
    { id: 'a', date: '2026-11-05', time: '18:00' },
    { id: 'b', date: '2026-11-05', time: '21:00', cancelled: true },
  ];
  const two = [
    { id: 's1', matchId: 'a', phone, name: 'Queda', waiting: false },
    { id: 's2', matchId: 'b', phone, name: 'Queda', waiting: false },
  ];
  assert.equal(promoForPlayer({ player: two[0], players: two, matches: pair, prices }), null);
  assert.equal(amountOwed(two[0], { players: two, matches: pair, prices }), 5000);
  assert.equal(amountOwed(two[1], { players: two, matches: pair, prices }), 0);
  const priced = [
    { id: 'a', date: '2026-11-04', time: '18:00', price: 8000 },
    { id: 'b', date: '2026-11-04', time: '21:00', price: 8000, cancelled: true },
  ];
  assert.equal(amountOwed(two[0], { players: two, matches: priced, prices }), 8000);
  const paid = { ...two[0], paid: true, split: true, cash: 4500, transfer: 0, fromCredit: 0, cashTo: 'Gustavo' };
  assert.equal(amountOwed(paid, { players: [paid, two[1]], matches: pair, prices }), 500);
  assert.equal(paid.cash, 4500);
  const debt = playerDebt({ person: { name: 'Queda', phone }, players: [paid, two[1]], matches: pair, prices });
  assert.equal(debt.total, 500);
  assert.deepEqual(debt.rows.map((row) => row.matchId), ['a']);
  const paidDay = [
    { id: 'a', date: '2026-11-07', time: '18:00' },
    { id: 'b', date: '2026-11-07', time: '21:00' },
  ];
  const paidPlayers = [
    { id: 'i1', matchId: 'a', phone, name: 'Pago', paid: true, split: true, cash: 4500, cashTo: 'Gustavo', transfer: 0, fromCredit: 0 },
    { id: 'i2', matchId: 'b', phone, name: 'Pago', paid: true, split: true, cash: 4500, cashTo: 'Gustavo', transfer: 0, fromCredit: 0 },
  ];
  const left = promoSettleLeaving({ player: paidPlayers[1], players: paidPlayers, matches: paidDay, prices, matchId: 'b' });
  assert.equal(left.newDue, 5000);
  assert.equal(left.received, 9000);
  assert.equal(left.credits[0].amount, 4000);
  assert.equal(left.credits[0].name, 'Gustavo');
  assert.equal(left.payments.length, 1);
  assert.equal(left.payments[0].playerId, 'i1');
  assert.equal(left.payments[0].cash, 5000);
  assert.ok(left.clearIds.includes('i2'));
  const afterLeave = [
    { ...paidPlayers[0], cash: 5000 },
    { ...paidPlayers[1], cash: 0, paid: false },
  ];
  const back = promoSettleJoining({
    player: afterLeave[1],
    players: afterLeave,
    matches: paidDay.map((match) => (match.id === 'b' ? { ...match, cancelled: true } : match)),
    prices,
    matchId: 'b',
    balances: [{ organizerName: 'Gustavo', amount: 4000 }],
  });
  assert.equal(back.newDue, 9000);
  assert.equal(back.spends[0].amount, 4000);
  assert.equal(back.payments.reduce((sum, row) => sum + row.cash + row.fromCredit, 0), 9000);
  const freed = promoRefundAfterFree({
    player: { id: 'i1', matchId: 'a', phone, paid: true, split: true, cash: 4500, cashTo: 'Gustavo', transfer: 0, fromCredit: 0 },
    players: [
      { id: 'i1', matchId: 'a', phone, paid: true, split: true, cash: 4500, cashTo: 'Gustavo', transfer: 0, fromCredit: 0 },
      { id: 'i3', matchId: 'c', phone, paid: true, split: true, cash: 4500, cashTo: 'Gustavo', transfer: 0, fromCredit: 0 },
    ],
    matches: [
      { id: 'a', date: '2026-11-07', time: '18:00' },
      { id: 'c', date: '2026-11-07', time: '21:00', cancelled: true },
    ],
    prices,
  });
  assert.equal(freed.newDue, 0);
  assert.equal(freed.received, 9000);
  assert.equal(freed.credits[0].amount, 9000);
  assert.equal(freed.payments.length, 0);
  assert.ok(freed.clearIds.includes('i3'));
});

test('dividir el pago usa la promo del día y no el partido suelto', () => {
  const matches = [
    { id: 'a', date: '2026-10-30', time: '18:00', startsAt: 1, price: 8000 },
    { id: 'b', date: '2026-10-30', time: '21:00', startsAt: 2, price: 8000 },
  ];
  const prices = { matchPrice: 5000, promo2Price: 9000, promo3Price: 12000 };
  const phone = '5491199998484';
  const people = [
    { id: 'hA', matchId: 'a', name: 'Maty Pikas', phone, waiting: false },
    { id: 'hB', matchId: 'b', name: 'Maty Pikas', phone, waiting: false },
    { id: 'g1A', matchId: 'a', name: 'Invitado 1', phone: '', invitedBy: 'hA', guestAuto: true, waiting: false },
    { id: 'g1B', matchId: 'b', name: 'Invitado 1', phone: '', invitedBy: 'hB', guestAuto: true, waiting: false },
    { id: 'g2A', matchId: 'a', name: 'Invitado 2', phone: '', invitedBy: 'hA', guestAuto: true, waiting: false },
    { id: 'g2B', matchId: 'b', name: 'Invitado 2', phone: '', invitedBy: 'hB', guestAuto: true, waiting: false },
  ];
  const order = [people[0], people[2], people[4]];
  const exact = allocateGuestPromo({ people: order, players: people, matches, prices, transfer: 27000 });
  assert.equal(exact.left, 0);
  assert.deepEqual(exact.rows.map((row) => row.transfer), [9000, 9000, 9000]);
  assert.deepEqual(exact.rows.map((row) => row.cap), [9000, 9000, 9000]);
  for (const row of exact.rows) {
    assert.deepEqual(row.matches.map((item) => item.transfer), [4500, 4500]);
    assert.equal(row.matches[0].match.id, 'a');
  }
  const surplus = allocateGuestPromo({ people: order, players: people, matches, prices, transfer: 30000 });
  assert.equal(surplus.left, 3000);
  assert.equal(surplus.transferLeft, 3000);
  assert.deepEqual(surplus.rows.map((row) => row.transfer), [9000, 9000, 9000]);
  const short = allocateGuestPromo({ people: order, players: people, matches, prices, transfer: 20000 });
  assert.equal(short.left, 0);
  assert.deepEqual(short.rows.map((row) => row.transfer), [9000, 9000, 2000]);
  assert.deepEqual(short.rows[2].matches.map((item) => item.transfer), [1000, 1000]);
  const solo = { id: 'g3A', matchId: 'a', name: 'Invitado 3', phone: '', invitedBy: 'hA', guestAuto: true, waiting: false };
  const plain = allocateGuestPromo({
    people: [people[0], solo],
    players: [...people, solo],
    matches,
    prices,
    transfer: 17000,
  });
  assert.equal(plain.rows[0].cap, 9000);
  assert.equal(plain.rows[1].cap, 8000);
  assert.equal(plain.left, 0);
  assert.equal(plain.rows[1].matches.length, 1);
  assert.equal(plain.rows[1].matches[0].transfer, 8000);
  const peso = allocateGuestPromo({ people: [people[0]], players: people, matches, prices, transfer: 1001 });
  assert.deepEqual(peso.rows[0].matches.map((item) => item.transfer), [501, 500]);
  assert.equal(peso.rows[0].matches[0].match.id, 'a');
});

test('promo de invitados: es quien invita + el nombre del invitado', () => {
  const matches = [
    { id: 'A', date: '2026-10-22', time: '19:00', startsAt: 1 },
    { id: 'B', date: '2026-10-22', time: '21:00', startsAt: 2 },
  ];
  const base = { phone: '', waiting: false };
  // Invitado 1 de Vinicio en A y de Ernesto en B: dos personas distintas, sin promo.
  const distintos = [
    { ...base, id: 'vA', matchId: 'A', name: 'Vinicio' },
    { ...base, id: 'eB', matchId: 'B', name: 'Ernesto' },
    { ...base, id: 'gA', matchId: 'A', name: 'Invitado 1', invitedBy: 'vA', guestAuto: true },
    { ...base, id: 'gB', matchId: 'B', name: 'Invitado 1', invitedBy: 'eB', guestAuto: true },
  ];
  assert.equal(promoForPlayer({ player: distintos[2], players: distintos, matches, prices: null }), null);
  assert.equal(promoForPlayer({ player: distintos[3], players: distintos, matches, prices: null }), null);
  assert.notEqual(playerPromoKey(distintos[2], distintos), playerPromoKey(distintos[3], distintos));
  assert.equal(playerPromoKey(distintos[2], distintos), 'g:n:vinicio|invitado 1');
  // El mismo Vinicio lleva a su Invitado 1 a los dos partidos del día: promo 2.
  const mismo = [
    { ...base, id: 'vA', matchId: 'A', name: 'Vinicio' },
    { ...base, id: 'vB', matchId: 'B', name: 'Vinicio' },
    { ...base, id: 'gA', matchId: 'A', name: 'Invitado 1', invitedBy: 'vA', guestAuto: true },
    { ...base, id: 'gB', matchId: 'B', name: 'Invitado 1', invitedBy: 'vB', guestAuto: true },
  ];
  const promo = promoForPlayer({ player: mismo[2], players: mismo, matches, prices: { matchPrice: 5000, promo2Price: 9000, promo3Price: 12000 } });
  assert.equal(promo?.label, 'Promo 2 partidos por $9.000');
  assert.equal(promo.share, 4500);
  assert.deepEqual(promo.rows.map((row) => row.player.id), ['gA', 'gB']);
  // Con el teléfono del anfitrión también: lo identifica igual en los dos partidos.
  const conTel = mismo.map((p) => (p.invitedBy ? p : { ...p, phone: '5491122223333', name: p.id === 'vA' ? 'Vini' : 'Vinicio R.' }));
  assert.equal(promoForPlayer({ player: conTel[3], players: conTel, matches, prices: null })?.count, 2);
  // Si no está el anfitrión en la lista, el invitado queda solo en su partido.
  assert.equal(personKey({ name: 'Invitado 1', invitedBy: 'borrado' }, []), 'g:id:borrado|invitado 1');
  // Un invitado con teléfono o ficha es esa persona, lo invite quien lo invite.
  assert.equal(personKey({ name: 'Juan', invitedBy: 'vA', rosterId: 'r9' }, mismo), 'r:r9');
  // amountOwed usa la parte de la promo solo para el invitado del mismo anfitrión.
  assert.equal(amountOwed(mismo[2], { players: mismo, matches, prices: null }), 4500);
  assert.equal(amountOwed(distintos[2], { players: distintos, matches, prices: null }), 5000);
});

test('invitados con el mismo nombre no se mezclan en resúmenes ni en Jugadores', () => {
  const players = [
    { id: 'vA', matchId: 'A', name: 'Vinicio', phone: '' },
    { id: 'eB', matchId: 'B', name: 'Ernesto', phone: '' },
    { id: 'gA', matchId: 'A', name: 'Invitado 1', invitedBy: 'vA', phone: '', paid: true, cash: 5000, cashTo: 'Gus', pendingTransfer: 1000, pendingTo: 'Gus' },
    { id: 'gB', matchId: 'B', name: 'Invitado 1', invitedBy: 'eB', phone: '', paid: true, cash: 5000, cashTo: 'Gus', pendingTransfer: 1000, pendingTo: 'Gus' },
  ];
  const summary = paymentsSummary({ players, roster: [] });
  assert.equal(summary.filter((row) => row.name === 'Invitado 1').length, 2);
  const pending = pendingTransfers({ players, roster: [] });
  assert.equal(pending.rows.filter((row) => row.name === 'Invitado 1').length, 2);
  // Una ficha de Jugadores que se llama igual no se lleva a los invitados.
  assert.equal(playerMatchesPerson(players[2], { id: 'r1', name: 'Invitado 1', phone: '' }), false);
  assert.equal(playerMatchesPerson(players[0], { id: 'r2', name: 'Vinicio', phone: '' }), true);
});

test('Se anotó con lista a quien organiza y conserva el dato viejo', () => {
  const staff = [
    { uid: 'gustavo', name: 'Gustavo', role: 'admin', active: true },
    { uid: 'martin', name: 'Martín', role: 'organizer', active: true },
    { uid: 'rita', name: 'Rita', role: 'organizer', active: true },
  ];
  const names = (match, extra) => signupOptions(match, staff, extra).map((item) => item.name);
  const solo = { viewers: ['gustavo'], adders: ['gustavo'], createdByUid: 'gustavo' };
  assert.deepEqual(names(solo), ['Gustavo']);
  assert.deepEqual(names(solo, { uid: 'martin', name: 'Martín' }), ['Gustavo', 'Martín']);
  assert.deepEqual(names({ viewers: ['*'], adders: ['gustavo'], createdByUid: 'gustavo', adderNames: [{ uid: 'martin', name: 'Martín' }] }), ['Gustavo']);
  const shared = { viewers: ['gustavo', 'martin'], adders: ['gustavo', 'martin'], createdByUid: 'gustavo' };
  assert.deepEqual(names(shared), ['Gustavo', 'Martín']);
  assert.deepEqual(names({ viewers: ['*'], adders: ['*'], createdByUid: 'gustavo' }), ['Gustavo', 'Martín', 'Rita']);
  const picked = signupForMatch(solo, { signedUpWith: 'martin', signedUpWithName: 'Martín' }, { uid: 'gustavo', name: 'Gustavo' });
  assert.deepEqual(picked, { signedUpWith: 'gustavo', signedUpWithName: 'Gustavo' });
  const kept = signupForMatch(shared, { signedUpWith: 'martin', signedUpWithName: 'Martín' }, { uid: 'gustavo', name: 'Gustavo' });
  assert.deepEqual(kept, { signedUpWith: 'martin', signedUpWithName: 'Martín' });
});

test('el pago lista solo a quien organiza y la compensación no aparece si es uno', () => {
  const staff = [
    { uid: 'gustavo', name: 'Gustavo', role: 'admin', active: true },
    { uid: 'martin', name: 'Martín', role: 'organizer', active: true },
    { uid: 'rita', name: 'Rita', role: 'organizer', active: true },
    { uid: 'baja', name: 'Baja', role: 'organizer', active: false },
  ];
  const solo = buildAccess({
    solo: true, viewerIds: [], adderIds: [], staff, creator: { uid: 'gustavo', name: 'Gustavo' },
  });
  assert.deepEqual(payeeNames(solo, staff), ['Gustavo']);
  assert.equal(compensationApplies([solo], staff), false);
  const listed = { viewers: ['gustavo'], adders: ['gustavo'], createdByUid: 'gustavo', adderNames: [{ uid: 'martin', name: 'Martín' }] };
  assert.deepEqual(matchStaff(listed, staff).map((user) => user.name), ['Gustavo']);
  assert.deepEqual(payeeNames(listed, staff, ['Martín', 'Gustavo']), ['Gustavo', 'Martín']);
  const onlyAdds = { viewers: ['*'], adders: ['gustavo'], createdByUid: 'gustavo' };
  assert.deepEqual(payeeNames(onlyAdds, staff), ['Gustavo']);
  assert.equal(compensationApplies([onlyAdds, { ...solo, cancelled: true, viewers: ['*'], adders: ['*'] }], staff), false);
  const shared = { viewers: ['gustavo', 'martin'], adders: ['gustavo', 'martin'], createdByUid: 'gustavo' };
  assert.deepEqual(payeeNames(shared, staff), ['Gustavo', 'Martín']);
  assert.equal(payeeNames(shared, staff).includes('Rita'), false);
  assert.equal(compensationApplies([shared], staff), true);
  assert.equal(compensationApplies([solo, shared], staff), true);
  const open = { viewers: ['*'], adders: ['*'], createdByUid: 'gustavo' };
  assert.deepEqual(payeeNames(open, staff), ['Gustavo', 'Martín', 'Rita']);
  const withCreator = { viewers: ['*'], adders: ['martin'], createdByUid: 'gustavo' };
  assert.deepEqual(payeeNames(withCreator, staff), ['Gustavo', 'Martín']);
});

test('permisos del partido: todos, solo yo, límite y sin excepción de admin', () => {
  const staff = [
    { uid: 'gustavo', name: 'Gustavo', role: 'admin' },
    { uid: 'martin', name: 'Martín', role: 'organizer' },
  ];
  const imported = importAccess({ uid: 'gustavo', name: 'Gustavo' });
  assert.equal(imported.solo, true);
  assert.deepEqual(imported.viewers, ['gustavo']);
  assert.deepEqual(imported.adders, ['gustavo']);
  assert.equal(imported.createdByUid, 'gustavo');
  assert.equal(canView(imported, 'gustavo'), true);
  assert.equal(canView(imported, 'martin'), false);
  const importedOpen = importAccess({ uid: 'gustavo', name: 'Gustavo' }, false);
  assert.deepEqual(importedOpen.viewers, ['*']);
  assert.equal(canView(importedOpen, 'martin'), true);
  const open = publicAccess({ uid: 'gustavo', name: 'Gustavo' });
  assert.deepEqual(open.viewers, ['*']);
  assert.equal(isRestricted({ viewers: open.viewers }), false);
  assert.equal(canView({ viewers: ['*'] }, 'martin'), true);
  assert.equal(canView({}, 'martin'), true);
  const solo = buildAccess({
    solo: true,
    viewerIds: ['gustavo', 'martin'],
    adderIds: ['gustavo', 'martin'],
    staff,
    creator: { uid: 'gustavo', name: 'Gustavo' },
  });
  assert.deepEqual(solo.viewers, ['gustavo']);
  assert.deepEqual(solo.adders, ['gustavo']);
  assert.equal(canView(solo, 'gustavo'), true);
  assert.equal(canView(solo, 'admin-uid'), false);
  assert.equal(canAdd(solo, 'martin'), false);
  assert.equal(canDelete(solo, 'admin-uid'), false);
  assert.equal(canDelete(solo, 'gustavo'), true);
  assert.equal(canEditAccess(solo, 'gustavo'), true);
  assert.equal(canEditAccess(solo, 'admin-uid'), false);
  const picked = buildAccess({
    solo: false,
    viewerIds: ['gustavo', 'martin'],
    adderIds: ['gustavo'],
    limits: [{ uid: 'gustavo', max: 2 }, { uid: 'martin', max: 4 }],
    staff,
    creator: { uid: 'gustavo', name: 'Gustavo' },
  });
  assert.deepEqual(picked.viewers, ['*']);
  assert.deepEqual(picked.adders, ['gustavo']);
  assert.equal(canView(picked, 'martin'), true);
  assert.equal(canAdd(picked, 'martin'), false);
  assert.equal(limitFor(picked, 'gustavo'), 2);
  assert.equal(limitFor(picked, 'martin'), null);
  const players = [
    { addedBy: 'Gustavo', addedByUid: 'gustavo', waiting: false },
    { addedBy: 'Gustavo', waiting: true },
  ];
  assert.equal(addedCount(players, { uid: 'gustavo', name: 'Gustavo' }), 2);
  assert.equal(limitMessage(2), 'Llegaste a tu límite de 2 jugadores en este partido');
  const openLimits = buildAccess({
    solo: false,
    viewerIds: ['gustavo', 'martin'],
    adderIds: ['gustavo', 'martin'],
    limits: [{ uid: 'gustavo', max: null }, { uid: 'martin', max: '' }],
    staff,
    creator: { uid: 'gustavo', name: 'Gustavo' },
  });
  assert.deepEqual(openLimits.limits, []);
  assert.equal(limitFor(openLimits, 'gustavo'), null);
});

test('sin WhatsApp el perfil agrupa por plantel o por nombre', () => {
  const matches = [
    { id: 'viejo', date: '2026-10-15', time: '21:00', startsAt: Date.parse('2026-10-15T21:00:00-03:00') },
    { id: 'nuevo', date: '2026-10-22', time: '21:00', startsAt: Date.parse('2026-10-22T21:00:00-03:00') },
  ];
  const players = [
    { id: 'a', matchId: 'viejo', name: 'Ciro Díaz', phone: '', rosterId: 'ros-ciro', waiting: false, paid: true, amount: 5000, receivedBy: 'Gustavo', addedBy: 'Martín' },
    { id: 'b', matchId: 'nuevo', name: 'Ciro Díaz', phone: '', rosterId: 'ros-ciro', waiting: false, addedBy: 'Martín' },
    { id: 'c', matchId: 'nuevo', name: 'Ciro Díaz', phone: '', waiting: false, addedBy: 'Gustavo' },
    { id: 'd', matchId: 'nuevo', name: 'Otro', phone: '', waiting: false, paid: true, amount: 1000, receivedBy: 'Martín', addedBy: 'Martín' },
  ];
  const person = { id: 'ros-ciro', phone: '', name: 'Ciro Díaz' };
  assert.equal(playerMatchesPerson(players[0], person), true);
  assert.equal(playerMatchesPerson(players[2], person), true);
  assert.equal(playerMatchesPerson({ name: 'Ciro Díaz', phone: '', rosterId: 'otro' }, person), false);
  assert.equal(playerMatchesPerson(players[3], person), false);
  assert.equal(playerMatchesPerson({ name: 'Ciro Díaz', phone: '' }, { id: '', phone: '', name: 'Ciro Díaz' }), true);
  assert.equal(playerMatchesPerson({ name: 'Ciro Díaz', phone: '5491111111111' }, { id: '', phone: '', name: 'Ciro Díaz' }), false);
  const stats = playerStats({ rosterId: 'ros-ciro', name: 'Ciro Díaz', players, matches, now: Date.parse('2026-10-19T13:00:00-03:00') });
  assert.equal(stats.played, 1);
  assert.equal(playerRecord({ rosterId: 'ros-ciro', players, matches }).paidTotal, 5000);
  const ledger = paymentLedger({ rosterId: 'ros-ciro', name: 'Ciro Díaz', players, matches });
  assert.equal(ledger.total, 5000);
  assert.equal(signupLedger({ name: 'Otro', players }).total, 1);
  const signup = matchSignupState({ rosterId: 'ros-ciro', name: 'Ciro Díaz', match: matches[1], players });
  assert.equal(signup.state, 'anotado');
  const other = matchSignupState({ name: 'Libre', match: matches[1], players });
  assert.equal(other.existing, false);
  const summary = paymentsSummary({ players, roster: [{ id: 'ros-ciro', name: 'Ciro Díaz', phone: '' }] });
  const ciro = summary.find((row) => row.name === 'Ciro Díaz');
  assert.equal(ciro.rosterId, 'ros-ciro');
  assert.equal(ciro.paidTotal, 5000);
});

test('el recordatorio de la transferencia nombra ayer, el día o la fecha', () => {
  const now = new Date('2026-10-19T13:00:00-03:00');
  assert.equal(transferReminderWhen('2026-10-19', now), 'de hoy');
  assert.equal(transferReminderWhen('2026-10-18', now), 'de ayer');
  assert.equal(transferReminderWhen('2026-10-17', now), 'del sábado');
  assert.equal(transferReminderWhen('2026-10-12', now), 'del lunes');
  assert.equal(transferReminderWhen('2026-10-11', now), 'del 11/10');
  assert.equal(transferReminderWhen('2026-10-20', now), 'del 20/10');
  assert.equal(transferReminderWhen('2026-10-19T21:00', now), '');
  const text = transferReminderText('Ana', 'de ayer');
  assert.equal(text, 'Qué tal Ana? No te olvides de transferirme el partido de ayer porfa');
  assert.equal(text.includes('http'), false);
  assert.equal(text.includes('$'), false);
  assert.equal(givenName({ name: 'Ani', rosterId: 'r1', shortName: 'Ani' }, [{ id: 'r1', name: 'Ana María López', shortName: 'Ani' }]), 'Ani');
  assert.equal(givenName({ name: 'Ana María López', rosterId: 'r1' }, [{ id: 'r1', name: 'Ana María López', shortName: 'Ani' }]), 'Ani');
  assert.equal(givenName({ name: 'Ana María López', rosterId: 'r1' }, [{ id: 'r1', name: 'Ana María López' }]), 'Ana');
  assert.equal(givenName({ name: 'Luis Gómez' }, []), 'Luis');
  assert.equal(givenName({ name: '' }, []), '');
  const url = waSendUrl({ phone: '5491112345678', text: transferReminderText('Juan', transferReminderWhen('2026-10-11', now)) });
  assert.equal(url.startsWith('https://wa.me/5491112345678?text='), true);
  assert.equal(decodeURIComponent(url.split('text=')[1]), 'Qué tal Juan? No te olvides de transferirme el partido del 11/10 porfa');
});

test('hoy sigue en la lista todo el día y lo anterior va al historial', () => {
  const now = Date.parse('2026-10-19T13:00:00-03:00');
  const matches = [
    { id: 'viejo', date: '2026-10-12', time: '19:00' },
    { id: 'ayer', date: '2026-10-18', time: '21:00' },
    { id: 'hoy-temprano', date: '2026-10-19', time: '10:00' },
    { id: 'hoy-noche', date: '2026-10-19', time: '21:00' },
    { id: 'cancelado', date: '2026-10-20', time: '18:00', cancelled: true },
    { id: 'manana', date: '2026-10-20', time: '19:00' },
  ];
  assert.deepEqual(currentMatches(matches, now).map((match) => match.id), ['hoy-temprano', 'hoy-noche', 'cancelado', 'manana']);
  const horizon = [
    { id: 'hoy', date: '2026-10-19', time: '21:00' },
    { id: 'mas7', date: '2026-10-26', time: '21:00' },
    { id: 'mas8', date: '2026-10-27', time: '21:00' },
    { id: 'ayer', date: '2026-10-18', time: '21:00' },
  ];
  const split = splitNear(horizon, now);
  assert.deepEqual(split.next.map((match) => match.id), ['hoy', 'mas7']);
  assert.deepEqual(split.later.map((match) => match.id), ['mas8']);
  assert.equal(split.limit, '2026-10-26');
  assert.deepEqual(pastMatches(matches, now).map((match) => match.id), ['ayer', 'viejo']);
  assert.equal(matchAlreadyPlayed({ date: '2026-10-18', time: '21:00' }, now), true);
  assert.equal(matchAlreadyPlayed({ date: '2026-10-19', time: '10:00' }, now), false);
  assert.equal(matchAlreadyPlayed({ date: '2026-10-22', time: '21:00' }, now), false);
  assert.deepEqual(upcomingMatches(matches, now).map((match) => match.id), ['hoy-noche', 'manana']);
  const many = [];
  for (let i = 0; i < 40; i++) {
    const date = addDays('2026-10-18', -i);
    many.push({ id: date, date, time: '21:00', startsAt: toEpoch(date, '21:00') });
  }
  many.push({ id: 'hoy', date: '2026-10-19', time: '10:00', startsAt: toEpoch('2026-10-19', '10:00') });
  many.push({ id: 'despues', date: '2026-10-22', time: '21:00', startsAt: toEpoch('2026-10-22', '21:00') });
  const recent = historyWindow(many, null, now);
  assert.equal(recent.matches.length, HISTORY_PAGE);
  assert.equal(recent.hasMore, true);
  assert.equal(recent.matches[0].id, '2026-10-18');
  assert.equal(recent.matches.at(-1).id, addDays('2026-10-18', -(HISTORY_PAGE - 1)));
  const nextPage = historyWindow(many, null, now, 2);
  assert.equal(nextPage.matches.length, 40);
  assert.equal(nextPage.hasMore, false);
  assert.equal(nextPage.matches.at(-1).id, addDays('2026-10-18', -39));
  const boundary = addDays('2026-10-18', -(HISTORY_PAGE - 1));
  const paired = many.filter((match) => match.date !== boundary).concat([
    { id: 'par-temprano', date: boundary, time: '19:00', startsAt: toEpoch(boundary, '19:00') },
    { id: 'par-noche', date: boundary, time: '21:00', startsAt: toEpoch(boundary, '21:00') },
    { id: 'mas-viejo', date: addDays(boundary, -1), time: '21:00', startsAt: toEpoch(addDays(boundary, -1), '21:00') },
  ]);
  const packed = historyWindow(paired, null, now);
  assert.equal(packed.matches.some((match) => match.id === 'par-temprano'), true);
  assert.equal(packed.matches.some((match) => match.id === 'par-noche'), true);
  assert.equal(packed.matches.some((match) => match.id === 'mas-viejo'), false);
  assert.equal(packed.hasMore, true);
  assert.equal(recent.matches.some((match) => match.date >= '2026-10-19'), false);
  const outside = historyWindow(many, { day: '2026-09-09' }, now);
  assert.equal(outside.matches.length, 1);
  assert.equal(outside.matches[0].date, '2026-09-09');
  assert.equal(historyWindow(many, { day: '2026-10-19' }, now).matches.length, 0);
  const range = historyWindow(many, { from: '2026-10-15', to: '2026-10-12' }, now);
  assert.deepEqual(range.matches.map((match) => match.date), ['2026-10-15', '2026-10-14', '2026-10-13', '2026-10-12']);
  const visible = [
    { id: 'solo', date: '2026-10-18', time: '21:00', viewers: ['gustavo'], createdByUid: 'gustavo' },
    { id: 'abierto', date: '2026-10-18', time: '19:00', viewers: ['*'] },
  ].filter((match) => canView(match, 'martin'));
  assert.deepEqual(historyWindow(visible, { day: '2026-10-18' }, now).matches.map((match) => match.id), ['abierto']);
  const bounds = historyBounds(null, now);
  const plan = matchQueryPlan('history', bounds, '2026-10-19');
  assert.equal(plan.limit, 30);
  assert.deepEqual(plan.orderBy, ['date', 'desc']);
  assert.ok(plan.filters.some((filter) => filter.op === 'array-contains-any' && filter.field === 'viewers'));
  assert.ok(plan.filters.some((filter) => filter.field === 'date' && filter.op === '<' && filter.value === '2026-10-19'));
  const ranged = matchQueryPlan('history', historyBounds({ from: '2026-10-01', to: '2026-10-10' }, now), '2026-10-19');
  assert.equal(ranged.limit, null);
  assert.ok(ranged.filters.some((filter) => filter.op === '>=' && filter.value === '2026-10-01'));
  assert.ok(ranged.filters.some((filter) => filter.op === '<=' && filter.value === '2026-10-10'));
  const upcoming = matchQueryPlan('upcoming', null, '2026-10-19');
  assert.equal(upcoming.limit, null);
  assert.ok(upcoming.filters.some((filter) => filter.field === 'date' && filter.op === '<=' && filter.value === '2026-11-01'));
  // v309: con token, por playerKey; sin token, solo los abiertos (ya no por createdByUid).
  const guest = guestListenPlan({ rosterId: 'ficha', organizerUid: 'org', shareToken: 'tokendegustavolargo1234', today: '2026-10-19' });
  assert.equal(guest.matches.limit, null);
  assert.equal(guest.until, '2026-11-01');
  assert.equal(guest.matches.filters.some((filter) => filter.field === 'viewers'), false);
  assert.equal(guest.matches.filters.some((filter) => filter.field === 'createdByUid'), false);
  assert.equal(guest.matches.filters.some((filter) => filter.field === 'playerKey' && filter.op === '==' && filter.value === 'tokendegustavolargo1234'), true);
  const guestNoToken = guestListenPlan({ rosterId: 'ficha', organizerUid: 'org', today: '2026-10-19' });
  assert.equal(guestNoToken.matches.filters.some((filter) => filter.field === 'createdByUid'), false);
  assert.equal(guestNoToken.matches.filters.some((filter) => filter.field === 'viewers' && filter.value === '*'), true);
  assert.equal(guest.matches.filters.some((filter) => filter.field === 'date' && filter.op === '<=' && filter.value === '2026-11-01'), true);
  // v309: la consulta por token fija playerVisible == true (las reglas lo exigen).
  assert.equal(guest.matches.filters.some((filter) => filter.field === 'playerVisible' && filter.op === '==' && filter.value === true), true);
  assert.equal(guest.linkMatches.filters.some((filter) => filter.field === 'viewers' && filter.value === '*'), true);
  assert.equal(guest.linkMatches.filters.some((filter) => filter.field === 'createdByUid'), false);
  const linked = guestListenPlan({ rosterId: 'ficha', organizerUid: 'org', today: '2026-10-19', shareToken: 'tokendegustavolargo1234' });
  assert.equal(linked.linkMatches.filters.some((filter) => filter.field === 'viewers' && filter.value === '*'), true);
  assert.equal(linked.matches.filters.some((filter) => filter.field === 'viewers'), false);
  assert.equal(linked.linkPlayers.filters.some((filter) => filter.field === 'shareToken' && filter.value === 'tokendegustavolargo1234'), true);
  const open = guestListenPlan({ rosterId: 'ficha', today: '2026-10-19' });
  assert.equal(open.matches.filters.some((filter) => filter.field === 'createdByUid'), false);
  assert.equal(open.matches.limit, null);
  assert.equal(guest.players.filters.some((filter) => filter.field === 'rosterId' && filter.value === 'ficha'), true);
  assert.equal(guest.matches.collection, 'matches');
  assert.deepEqual(upcoming.orderBy, ['date', 'asc']);
  assert.ok(upcoming.filters.some((filter) => filter.op === '>=' && filter.value === '2026-10-19'));
  const byDate = playerStats({
    phone: '5491100002222',
    players: [{ matchId: 'fuera', matchDate: '2026-10-15', phone: '5491100002222', waiting: false }],
    matches: [],
    now,
  });
  assert.equal(byDate.played, 1);
  assert.equal(byDate.summary, 'Mayormente jueves');
});

test('equipos: toque, azar, baja y mensaje', () => {
  const main = ['ana', 'beto'];
  let teams = cyclePlayer({ bib: [], plain: [] }, 'ana', main);
  assert.deepEqual(teams, { bib: ['ana'], plain: [] });
  teams = cyclePlayer(teams, 'ana', main);
  assert.deepEqual(teams, { bib: [], plain: ['ana'] });
  teams = cyclePlayer(teams, 'ana', main);
  assert.deepEqual(teams, { bib: [], plain: [] });
  assert.deepEqual(cyclePlayer(teams, 'espera', main), { bib: [], plain: [] });
  assert.deepEqual(normalizeTeams({ bib: ['ana', 'espera', 'ana'], plain: ['ana', 'beto'] }, main), { bib: ['ana'], plain: ['beto'] });
  assert.equal(teamsBalance({ bib: ['a'], plain: ['b'] }).balanced, true);
  assert.equal(teamsBalance({ bib: ['a', 'b'], plain: ['c'] }).balanced, false);
  assert.deepEqual(shuffleTeams(['a', 'b', 'c'], () => 0.999), { bib: ['a', 'b'], plain: ['c'] });
  const dropped = dropPlayer({ bib: ['ana', 'beto'], plain: [] }, 'beto');
  assert.equal(dropped.changed, true);
  assert.deepEqual(dropped.teams, { bib: ['ana'], plain: [] });
  assert.equal(dropPlayer({ bib: ['ana'], plain: [] }, 'otro').changed, false);
  const msg = teamsMessage({
    when: 'Martes 20/10 · 21:00 hs',
    venue: 'Polideportivo Colegiales',
    players: [{ id: 'ana', name: 'Ana' }, { id: 'beto', name: 'Beto' }],
    teams: { bib: ['ana'], plain: ['beto'] },
  });
  assert.match(msg, /Con pechera \(1\)/);
  assert.match(msg, /1\. Ana/);
  assert.match(msg, /Sin pechera \(1\)/);
  assert.match(msg, /1\. Beto/);
  assert.deepEqual(teamsRecord({ bib: ['ana'], plain: ['ana'] }).teams, { bib: ['ana'], plain: [] });
  const moved = movePlayer({ bib: [], plain: [] }, 'ana', 'bib', ['ana', 'beto'], 1);
  assert.deepEqual(moved.teams, { bib: ['ana'], plain: [] });
  const full = movePlayer(moved.teams, 'beto', 'bib', ['ana', 'beto'], 1);
  assert.equal(full.ok, false);
  assert.equal(full.side, 'bib');
  assert.deepEqual(movePlayer(moved.teams, 'ana', 'none', ['ana', 'beto'], 1).teams, { bib: [], plain: [] });
  assert.deepEqual(normalizeScore(undefined), { bib: 0, plain: 0 });
  assert.deepEqual(bumpScore({ bib: 0, plain: 2 }, 'bib', 1), { bib: 1, plain: 2 });
  assert.deepEqual(bumpScore({ bib: 0, plain: 2 }, 'plain', -1), { bib: 0, plain: 1 });
  assert.deepEqual(bumpScore({ bib: 0, plain: 0 }, 'bib', -1), { bib: 0, plain: 0 });
  assert.deepEqual(bumpScore({ bib: 999, plain: 0 }, 'bib', 1), { bib: 999, plain: 0 });
  assert.equal(bumpGoals(0, 1), 1);
  assert.equal(bumpGoals(0, -1), 0);
  assert.equal(bumpGoals(99, 1), 99);
  assert.equal(bumpGoals(undefined, 2), 2);
  assert.equal(scoreLine(undefined), '');
  assert.equal(scoreLine({ bib: 2, plain: 0 }), 'Con pechera 2 – 0 Sin pechera');
  assert.equal(goaliesLeft(['a', 'b'], ['b']), 1);
  assert.match(teamsMessage({ when: 'Martes', venue: 'Sede', players: [], teams: { bib: [], plain: [] }, score: { bib: 2, plain: 1 } }), /Marcador: Con pechera 2 – Sin pechera 1/);
});

test('equipos equilibrados por nivel y cambio de lugar', () => {
  const even = balanceTeams([
    { id: 'a', level: 10 },
    { id: 'b', level: 1 },
    { id: 'c', level: 9 },
    { id: 'd', level: 2 },
  ], { cap: 2, rng: () => 0 });
  const sum = (ids) => ids.reduce((total, id) => total + ({ a: 10, b: 1, c: 9, d: 2 }[id]), 0);
  assert.equal(even.bib.length, 2);
  assert.equal(even.plain.length, 2);
  assert.equal(sum(even.bib), sum(even.plain));
  const capped = balanceTeams([
    { id: 'a', level: 10 },
    { id: 'b', level: 9 },
    { id: 'c', level: 1 },
  ], { cap: 1, rng: () => 0 });
  assert.deepEqual([...capped.bib, ...capped.plain].sort(), ['a', 'b']);
  const defaults = balanceTeams([{ id: 'a' }, { id: 'b', level: 10 }, { id: 'c' }, { id: 'd', level: 10 }], { cap: 2, rng: () => 0 });
  const side = (id) => (defaults.bib.includes(id) ? 'bib' : 'plain');
  assert.notEqual(side('b'), side('d'));
  assert.deepEqual(dropPlayerOn({ bib: ['a', 'b'], plain: ['c'] }, 'a', { targetId: 'c', allowedIds: ['a', 'b', 'c'] }).teams, { bib: ['c', 'b'], plain: ['a'] });
  assert.deepEqual(dropPlayerOn({ bib: ['a', 'b', 'c'], plain: [] }, 'a', { targetId: 'c', allowedIds: ['a', 'b', 'c'] }).teams.bib, ['c', 'b', 'a']);
  assert.deepEqual(dropPlayerOn({ bib: ['a'], plain: [] }, 'x', { side: 'plain', allowedIds: ['a', 'x'], cap: 2 }).teams, { bib: ['a'], plain: ['x'] });
  assert.equal(dropPlayerOn({ bib: ['a'], plain: [] }, 'x', { side: 'bib', allowedIds: ['a', 'x'], cap: 1 }).ok, false);
});

test('armar equipos reparte posiciones sin empeorar los niveles', () => {
  const same = (teams, a, b) => (teams.bib.includes(a) && teams.bib.includes(b)) || (teams.plain.includes(a) && teams.plain.includes(b));
  const sum = (teams, levels) => teams.bib.reduce((total, id) => total + levels[id], 0);
  const keepers = [
    { id: 'g1', level: 9, positions: ['Arquero'] },
    { id: 'g2', level: 9, positions: ['Arquero'] },
    { id: 'a', level: 10, positions: ['Ataque'] },
    { id: 'b', level: 1 },
    { id: 'c', level: 1 },
    { id: 'd', level: 1 },
  ];
  const keeperLevels = { g1: 9, g2: 9, a: 10, b: 1, c: 1, d: 1 };
  for (const rng of [() => 0, () => 0.99]) {
    const out = balanceTeams(keepers, { cap: 3, rng });
    assert.equal(same(out, 'g1', 'g2'), false);
    assert.equal(out.bib.length, 3);
    assert.equal(out.plain.length, 3);
    assert.equal(Math.abs(sum(out, keeperLevels) - (31 - sum(out, keeperLevels))), 9);
  }
  const unknown = balanceTeams([
    { id: 'g1', level: 9, positions: ['Arquero'] },
    { id: 'g2', level: 9, positions: ['Golero'] },
    { id: 'a', level: 10, positions: ['Ataque'] },
    { id: 'b', level: 1 },
    { id: 'c', level: 1 },
    { id: 'd', level: 1 },
  ], { cap: 3, rng: () => 0 });
  assert.equal(same(unknown, 'g1', 'g2'), true);
  assert.equal(Math.abs(sum(unknown, keeperLevels) - (31 - sum(unknown, keeperLevels))), 7);
  const lines = balanceTeams([
    { id: 'd1', level: 5, positions: ['Defensa'] },
    { id: 'a1', level: 5, positions: ['Ataque'] },
    { id: 'a2', level: 5, positions: ['Ataque'] },
    { id: 'd2', level: 5, positions: ['Defensa'] },
  ], { cap: 2, rng: () => 0 });
  assert.equal(same(lines, 'd1', 'd2'), false);
  assert.equal(same(lines, 'a1', 'a2'), false);
  const flex = balanceTeams([
    { id: 'k', level: 5, positions: ['Arquero'] },
    { id: 'd1', level: 5, positions: ['Defensa'] },
    { id: 'd2', level: 5, positions: ['Defensa'] },
    { id: 'm', level: 5, positions: ['Arquero', 'Defensa'] },
  ], { cap: 2, rng: () => 0 });
  assert.equal(same(flex, 'k', 'm'), false);
  assert.equal(same(flex, 'd1', 'd2'), false);
  const wild = balanceTeams([
    { id: 'd1', level: 5, positions: ['Defensa'] },
    { id: 'w1', level: 5, positions: [] },
    { id: 'w2', level: 5 },
    { id: 'd2', level: 5, positions: ['Defensa'] },
  ], { cap: 2, rng: () => 0 });
  assert.equal(same(wild, 'd1', 'd2'), true);
  assert.equal(wild.bib.length, 2);
  assert.equal(wild.plain.length, 2);
  const levelsFirst = balanceTeams([
    { id: 'a1', level: 9, positions: ['Ataque'] },
    { id: 'd1', level: 5, positions: ['Defensa'] },
    { id: 'd2', level: 5, positions: ['Defensa'] },
    { id: 'a2', level: 1, positions: ['Ataque'] },
  ], { cap: 2, rng: () => 0 });
  const byLevel = { a1: 9, d1: 5, d2: 5, a2: 1 };
  assert.equal(same(levelsFirst, 'd1', 'd2'), true);
  assert.equal(same(levelsFirst, 'a1', 'a2'), true);
  assert.equal(sum(levelsFirst, byLevel), 10);
  const notOnlyKeeper = balanceTeams([
    { id: 'k', level: 9, positions: ['Arquero'] },
    { id: 'm', level: 9, positions: ['Arquero', 'Defensa'] },
    { id: 'a', level: 10, positions: ['Ataque'] },
    { id: 'b', level: 1 },
    { id: 'c', level: 1 },
    { id: 'd', level: 1 },
  ], { cap: 3, rng: () => 0 });
  assert.equal(same(notOnlyKeeper, 'k', 'm'), true);
  const wideCap = balanceTeams(keepers, { cap: 5, rng: () => 0 });
  assert.equal(wideCap.bib.length, 3);
  assert.equal(wideCap.plain.length, 3);
  assert.equal(same(wideCap, 'g1', 'g2'), false);
  assert.equal(Math.abs(sum(wideCap, keeperLevels) - (31 - sum(wideCap, keeperLevels))), 9);
  const odd = balanceTeams([
    { id: 'a', level: 10 },
    { id: 'b', level: 1 },
    { id: 'c', level: 9 },
    { id: 'd', level: 2 },
    { id: 'e', level: 3 },
  ], { cap: 5, rng: () => 0 });
  assert.equal(odd.bib.length + odd.plain.length, 5);
  assert.equal(Math.abs(odd.bib.length - odd.plain.length), 1);
  const withinOne = balanceTeams([
    { id: 'd1', level: 5, positions: ['Defensa'] },
    { id: 'd2', level: 5, positions: ['Defensa'] },
    { id: 'a1', level: 5.5, positions: ['Ataque'] },
    { id: 'a2', level: 4.5, positions: ['Ataque'] },
  ], { cap: 2, rng: () => 0 });
  const near = { d1: 5, d2: 5, a1: 5.5, a2: 4.5 };
  assert.equal(same(withinOne, 'd1', 'd2'), false);
  assert.equal(same(withinOne, 'a1', 'a2'), false);
  assert.equal(Math.abs(sum(withinOne, near) - (20 - sum(withinOne, near))), 1);
  const tooFar = balanceTeams([
    { id: 'd1', level: 5, positions: ['Defensa'] },
    { id: 'd2', level: 5, positions: ['Defensa'] },
    { id: 'a1', level: 6, positions: ['Ataque'] },
    { id: 'a2', level: 4, positions: ['Ataque'] },
  ], { cap: 2, rng: () => 0 });
  assert.equal(same(tooFar, 'd1', 'd2'), true);
  assert.equal(same(tooFar, 'a1', 'a2'), true);
  assert.equal(sum(tooFar, { d1: 5, d2: 5, a1: 6, a2: 4 }), 10);
});

test('fue al arco sube arriba en el orden en que se marcó y el cambio de lugar sigue', async () => {
  assert.deepEqual(orderByGoal(['a', 'b', 'c', 'd'], [
    { id: 'a' },
    { id: 'b', inGoal: true, inGoalAt: 200 },
    { id: 'c', inGoal: true, inGoalAt: 100 },
    { id: 'd' },
  ]), ['c', 'b', 'a', 'd']);
  assert.deepEqual(orderByGoal(['c', 'b', 'a'], [
    { id: 'a', inGoal: true },
    { id: 'b', inGoal: true, inGoalAt: 50 },
    { id: 'c' },
  ]), ['a', 'b', 'c']);
  assert.deepEqual(orderByGoal(['a', 'b', 'c', 'd'], [
    { id: 'a' },
    { id: 'b' },
    { id: 'c', inGoal: true, inGoalAt: 100 },
    { id: 'd' },
  ]), ['c', 'a', 'b', 'd']);
  assert.deepEqual(orderByGoal(['b', 'a'], [
    { id: 'a', inGoal: true, inGoalAt: 5 },
    { id: 'b', inGoal: true, inGoalAt: 5 },
  ]), ['b', 'a']);
  assert.equal(nextInGoalAt([{ inGoal: true, inGoalAt: 10 }, { inGoal: false, inGoalAt: 99 }], 12), 12);
  assert.equal(nextInGoalAt([{ inGoal: true, inGoalAt: 12 }], 12), 13);
  const marked = [
    { id: 'c', inGoal: true, inGoalAt: 100 },
    { id: 'b', inGoal: true, inGoalAt: 200 },
    { id: 'a' },
    { id: 'd' },
  ];
  const shown = orderTeamsByGoal({ bib: ['a', 'b', 'c', 'd'], plain: [] }, marked);
  assert.deepEqual(shown.bib, ['c', 'b', 'a', 'd']);
  const swapped = dropPlayerOn(shown, 'a', { targetId: 'd', allowedIds: ['a', 'b', 'c', 'd'] });
  assert.deepEqual(orderTeamsByGoal(swapped.teams, marked).bib, ['c', 'b', 'd', 'a']);
  const across = dropPlayerOn(
    orderTeamsByGoal({ bib: ['c', 'a'], plain: ['d'] }, marked),
    'a',
    { targetId: 'd', allowedIds: ['a', 'c', 'd'] },
  );
  assert.deepEqual(orderTeamsByGoal(across.teams, marked), { bib: ['c', 'd'], plain: ['a'] });

  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  store.key = 'f7c-test-arco';
  const mid = await store.addMatch({ date: '2026-11-20', time: '21:00' }, 'Gustavo');
  const match = { id: mid, date: '2026-11-20', capacity: 14 };
  const ana = await store.addPlayer(match, { name: 'Ana', phone: '' }, 'Gustavo');
  const beto = await store.addPlayer(match, { name: 'Beto', phone: '' }, 'Gustavo');
  const ciro = await store.addPlayer(match, { name: 'Ciro', phone: '' }, 'Gustavo');
  await store.setTeams(mid, { bib: [ana, beto, ciro], plain: [] }, 'Gustavo');
  await store.setInGoal(ciro, true);
  await store.setInGoal(ana, true);
  let db = JSON.parse(mem.get('f7c-test-arco'));
  const anaAt = db.players[ana].inGoalAt;
  assert.equal(db.players[ciro].inGoal, true);
  assert.equal(db.players[ana].inGoal, true);
  assert.equal(db.players[beto].inGoal, undefined);
  assert.ok(db.players[ciro].inGoalAt < anaAt);
  await store.setInGoal(ana, true);
  db = JSON.parse(mem.get('f7c-test-arco'));
  assert.equal(db.players[ana].inGoalAt, anaAt);
  const players = [ana, beto, ciro].map((id) => ({ id, ...db.players[id] }));
  assert.deepEqual(orderByGoal([ana, beto, ciro], players), [ciro, ana, beto]);
  await store.setInGoal(ana, false);
  db = JSON.parse(mem.get('f7c-test-arco'));
  assert.equal(db.players[ana].inGoal, false);
  assert.equal('inGoalAt' in db.players[ana], false);
  const after = [ana, beto, ciro].map((id) => ({ id, ...db.players[id] }));
  assert.deepEqual(orderByGoal(db.matches[mid].teams.bib, after), [ciro, ana, beto]);
});

test('importar historial lee fecha, hora y jugadores de varios partidos', () => {
  const text = `Jueves 16/10 21hs
1. Juan Pérez
2. Ana Gómez 11 5555-6666

[17/10/26, 19:30] Gustavo:
1. Pedro
2. Pedro
1. Luis`;
  const blocks = parsePlayedMatchesFromText(text, { now: new Date('2026-10-19T13:00:00-03:00') });
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0].date, '2026-10-16');
  assert.equal(blocks[0].time, '21:00');
  assert.deepEqual(blocks[0].players.map((player) => player.name), ['Juan Pérez', 'Ana Gómez']);
  assert.match(blocks[0].players[1].phone, /5555/);
  assert.equal(blocks[1].date, '2026-10-17');
  assert.equal(blocks[1].time, '19:30');
  assert.deepEqual(blocks[1].players.map((player) => player.name), ['Pedro', 'Luis']);
  assert.equal(p('jueves 22/10 21hs', { now: new Date('2026-10-19T13:00:00-03:00') })[0].date, '2026-10-22');
});

test('importar historial: rango de hora y fecha con año', () => {
  const now = new Date('2026-10-19T13:00:00-03:00');
  const rows = parsePlayedMatchesFromText('Martes 20 a 21 12/12/2023\n1. Juan Pérez\n2. Ana', { now });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].date, '2023-12-12');
  assert.equal(rows[0].time, '20:00');
  assert.deepEqual(rows[0].players.map((player) => player.name), ['Juan Pérez', 'Ana']);
  const withHs = parsePlayedMatchesFromText('Martes 20hs a 21hs 12/12/23\n1. Ana', { now });
  assert.equal(withHs[0].date, '2023-12-12');
  assert.equal(withHs[0].time, '20:00');
  const minutes = parsePlayedMatchesFromText('12/12/2023 20:30 a 21:15\n1. Ana', { now });
  assert.equal(minutes[0].date, '2023-12-12');
  assert.equal(minutes[0].time, '20:30');
  const mismatch = p('Lunes 20 a 21 12/12/2023', { now });
  assert.equal(mismatch[0].date, '2023-12-12');
  assert.equal(mismatch[0].time, '20:00');
  assert.ok(mismatch[0].warning);
});

test('compartir la app nombra el link de instalación', () => {
  const text = appShareMessage();
  assert.match(text, /Anotate con Mis Partidos/);
  assert.match(text, /Instalá la app desde acá/);
  assert.ok(text.includes(APP_INSTALL_URL));
  assert.equal(APP_INSTALL_URL, 'https://gustavofarg-hash.github.io/partidos/');
});

test('el enlace del jugador abre esa ficha', () => {
  assert.equal(playerLink('abc/1'), `${APP_INSTALL_URL}autoservicio/#/jugador/abc%2F1`);
  assert.equal(playerLink('abc', 'tok_en-1234567890abcd'), `${APP_INSTALL_URL}autoservicio/#/jugador/abc/tok_en-1234567890abcd`);
  assert.notEqual(playerLink('abc', 'aaaa'), playerLink('abc', 'bbbb'));
  assert.equal(playerLink('  '), '');
  assert.equal(isPlayerDeepLink('#/jugador/abc'), true);
  assert.equal(isPlayerDeepLink('#/jugador/'), false);
  assert.equal(isPlayerDeepLink('#/jugadores'), false);
  assert.equal(isPlayerDeepLink('#/'), false);
  assert.equal(isPlayerDeepLink('#/jugador/abc/tok_en-1234567890abcd'), true);
  assert.equal(organizerMatchesTitle('Gustavo Pérez'), 'Próximos partidos de Gustavo');
  assert.equal(organizerMatchesTitle('Martín'), 'Próximos partidos de Martín');
  assert.equal(organizerMatchesTitle('  '), '');
});

test('el enlace de un organizador solo muestra sus partidos y la anotación es de él', async () => {
  const now = Date.parse('2026-10-19T13:00:00-03:00');
  const person = { id: 'r', name: 'Ana', holders: ['gus', 'martin'] };
  const matches = [
    { id: 'ga', date: '2026-10-19', time: '21:00', createdByUid: 'gus' },
    { id: 'ma', date: '2026-10-19', time: '22:00', createdByUid: 'martin' },
    { id: 'hide', date: '2026-10-19', time: '23:00', createdByUid: 'gus', playerVisible: false },
  ];
  const solo = { id: 'solo', date: '2026-10-24', time: '18:00', createdByUid: 'gus', createdBy: 'Gus', viewers: ['gus'], adders: ['gus'], solo: true };
  const propia = { id: 'propia', date: '2026-10-19', time: '19:00', createdByUid: 'gus', createdBy: 'Gustavo', viewers: ['gus'], adders: ['gus'], solo: false };
  assert.deepEqual(selfSignupRows({ person, matches: [...matches, solo, propia], now, organizerUid: 'gus', organizerName: 'Gustavo', scoped: true }).map((row) => row.match.id), ['propia', 'ga', 'solo']);
  const named = selfSignupRows({
    person,
    matches: [...matches, { id: 'apodo', date: '2026-10-19', time: '20:00', createdBy: 'Gus', viewers: ['*'] }],
    now,
    organizerUid: 'otro',
    organizerName: 'Gustavo',
    scoped: true,
  });
  // v293: sin creador por uid ni adders, ese organizador no puede anotar ahí (las reglas lo niegan): no se muestra.
  assert.deepEqual(named.map((row) => row.match.id), []);
  assert.deepEqual(selfSignupRows({ person, matches, now }).map((row) => row.match.id).sort(), ['ga', 'ma']);
  const pending = pendingSelfSignups({
    uid: 'gus',
    matches: [{ id: 'ga', createdByUid: 'gus' }, { id: 'ma', createdByUid: 'martin' }],
    players: [
      { id: '1', matchId: 'ga', tentative: true, selfSignup: true, addedByUid: 'gus', createdAt: 2 },
      { id: '2', matchId: 'ma', tentative: true, selfSignup: true, addedByUid: 'martin', createdAt: 3 },
    ],
  });
  assert.deepEqual(pending.map((row) => row.player.id), ['1']);
  assert.equal(pendingSelfSignups({
    uid: 'z',
    admin: true,
    matches: [{ id: 'ma', createdByUid: 'martin' }],
    players: [{ id: '2', matchId: 'ma', tentative: true, selfSignup: true, addedByUid: 'martin', createdAt: 1 }],
  }).length, 0, 'v260: el admin tampoco ve las del link de otro');
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  store.key = 'f7c-share-link';
  store.actor = { uid: 'gus', name: 'Gustavo' };
  await store.init();
  const token = await store.ensureShareToken('gus', 'Gustavo');
  assert.equal(await store.ensureShareToken('gus', 'Gustavo'), token);
  assert.equal(store.shareOrganizer(token).name, 'Gustavo');
  const rosterId = await store.addRoster({ name: 'Ana Link', phone: '5491170002060' }, 'Gustavo');
  const matchId = await store.addMatch({ date: '2026-10-19', time: '21:00', capacity: 14 }, 'Gustavo');
  const raw = JSON.parse(mem.get('f7c-share-link'));
  raw.matches[matchId].createdByUid = 'gus';
  mem.set('f7c-share-link', JSON.stringify(raw));
  const playerId = await store.selfJoin({ id: matchId, date: '2026-10-19', time: '21:00', capacity: 14, createdByUid: 'gus' }, { id: rosterId, name: 'Ana Link' }, { organizer: { uid: 'gus', name: 'Gustavo', token } });
  const saved = JSON.parse(mem.get('f7c-share-link'));
  assert.equal(saved.players[playerId].addedByUid, 'gus');
  assert.equal(saved.players[playerId].addedBy, 'Gustavo');
  assert.equal(saved.players[playerId].signedUpWith, 'gus');
  const log = Object.values(saved.log).find((row) => row.type === 'se anotó' && row.playerName === 'Ana Link');
  assert.equal(log.actorName, 'Gustavo');
  assert.equal(log.actorUid, 'gus');
});

test('cancelar no arma recordatorio y el mensaje no lleva link', () => {
  const match = { id: 'm', date: '2026-10-26', time: '21:00', cancelled: true, notes: 'Lluvia' };
  const start = toEpoch(match.date, match.time);
  const players = [{ id: 'p1', name: 'Teo', phone: '5491166662222' }];
  assert.equal(needsReminderBanner(match, players, start - 60_000), false);
  assert.deepEqual(matchesCrossingReminderWindow([match], start - 3 * 3600e3, start - 60_000), []);
  const text = cancelMessage({ player: players[0], match, venue: 'Polideportivo Colegiales' });
  assert.match(text, /Hola Teo, se canceló/);
  assert.match(text, /Motivo: Lluvia/);
  assert.equal(text.includes('confirmar.html'), false);
  const links = cancelLinks({ match, players: [...players, { id: 'p2', name: 'Sin', phone: '' }], venue: 'Polideportivo Colegiales' });
  assert.equal(links.length, 1);
  assert.match(links[0].waUrl, /^https:\/\/wa\.me\/5491166662222\?text=/);
  assert.equal(decodeURIComponent(links[0].waUrl).includes('confirmar.html'), false);
});

test('con jugadores no se borra, el contador sigue y las notas quedan en la ficha', async () => {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  store.key = 'f7c-test-cancel';
  await store.init();
  const empty = await store.addMatch({ date: '2026-11-02', time: '18:00', note: '' }, 'Gustavo');
  assert.equal(JSON.parse(mem.get('f7c-test-cancel')).matches[empty].playerCount, 0);
  await store.deleteMatch(empty);
  assert.equal(JSON.parse(mem.get('f7c-test-cancel')).matches[empty], undefined);
  const mid = await store.addMatch({ date: '2099-11-20', time: '21:00', note: '' }, 'Gustavo');
  const main = await store.addPlayer({ id: mid, date: '2099-11-20', capacity: 14 }, { name: 'Teo', phone: '5491166662222' }, 'Gustavo');
  await store.addPlayer({ id: mid, date: '2099-11-20', capacity: 14 }, { name: 'Espera', phone: '' }, 'Gustavo', { waiting: true });
  let db = JSON.parse(mem.get('f7c-test-cancel'));
  assert.equal(db.matches[mid].playerCount, 1); // v336: la espera no ocupa lugar
  assert.equal(db.matches[mid].waitCount, 1);
  await assert.rejects(() => store.deleteMatch(mid), (err) => err.code === 'has-players');
  await store.deletePlayer(main);
  assert.equal(JSON.parse(mem.get('f7c-test-cancel')).matches[mid].playerCount, 0);
  const long = 'x'.repeat(2500);
  await store.updateMatch(mid, { cancelled: true, cancelledAt: 5, cancelledBy: 'gustavo', notes: long }, 'Gustavo');
  db = JSON.parse(mem.get('f7c-test-cancel'));
  assert.equal(db.matches[mid].cancelled, true);
  assert.equal(db.matches[mid].notes.length, 2000);
  assert.equal(db.matches[mid].playerCount, 0);
  const card = Object.values(db.confirmations).find((item) => item.matchId === mid);
  assert.equal(card.cancelled, true);
  assert.equal(card.notes.length, 2000);
  assert.equal('phone' in card, false);
  await store.updateMatch(mid, { cancelled: false }, 'Gustavo');
  db = JSON.parse(mem.get('f7c-test-cancel'));
  assert.equal(db.matches[mid].cancelled, false);
  assert.equal(db.matches[mid].cancelledAt, null);
  assert.equal(db.matches[mid].notes.length, 2000);
  assert.equal(Object.values(db.confirmations).find((item) => item.matchId === mid).cancelled, false);
});

test('sha256 y privacidad del WhatsApp: el otro organizador no ve el número', async () => {
  assert.equal(sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(phoneKey(''), '');
  assert.equal(phoneKey('11 1234-5678'), phoneKey('5491112345678'));
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  store.key = 'f7c-test-privacy';
  store.setActor({ uid: 'gustavo', name: 'Gustavo' });
  const mid = await store.addMatch({ date: '2026-10-22', time: '21:00', note: '' }, 'Gustavo');
  const pid = await store.addPlayer({ id: mid, date: '2026-10-22', capacity: 14 }, { name: 'Juan Pérez', phone: '5491112345678' }, 'Gustavo');
  const raw = JSON.parse(mem.get('f7c-test-privacy'));
  assert.equal(raw.players[pid].phone, undefined);
  assert.equal(raw.players[pid].hasPhone, true);
  assert.equal(raw.contacts.players[pid].phone, '5491112345678');
  assert.equal(raw.contacts.players[pid].ownerUid, 'gustavo');
  assert.equal(raw.contacts.players[pid].visibleToAll, false);
  assert.equal(raw.players[pid].phoneKey, phoneKey('5491112345678'));
  let seen = null;
  store.subscribe((snap) => { seen = snap; });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(seen.players.find((p) => p.id === pid).phone, '5491112345678');
  store.setActor({ uid: 'martin', name: 'Martín' });
  await new Promise((resolve) => setTimeout(resolve, 0));
  const hidden = seen.players.find((p) => p.id === pid);
  assert.equal(hidden.phone, '');
  assert.equal(hidden.phonePrivate, true);
  assert.equal(hidden.hasPhone, true);
  store.setActor({ uid: 'gustavo', name: 'Gustavo', role: 'admin' });
  const rosterId = await store.addRoster({ name: 'Juan Pérez', phone: '5491112345678' }, 'Gustavo');
  await store.setPhoneShared({ rosterId }, true);
  store.setActor({ uid: 'martin', name: 'Martín' });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(seen.players.find((p) => p.id === pid).phone, '5491112345678');
  assert.equal(seen.roster.find((r) => r.id === rosterId).phone, '5491112345678');
  const withKey = { phoneKey: phoneKey('5491112345678'), phone: '' };
  const withPhone = { phone: '5491112345678' };
  assert.equal(playerMatchesPerson(withKey, { id: 'ros', phone: '11 1234-5678', name: 'Juan' }), true);
  assert.equal(playerPromoKey(withKey), playerPromoKey(withPhone));
  assert.equal(playerPromoKey({ phone: '', rosterId: 'ros1' }), 'r:ros1');
  assert.equal(playerPromoKey({ phone: '', name: 'Solo' }), 'n:solo');
  assert.equal(phoneIdentity(withKey), phoneIdentity(withPhone));
  assert.equal(rosterHit({ name: 'Juan', phone: '', phoneKey: phoneKey('5491112345678') }, '1234'), false);
  store.setActor({ uid: 'gustavo', name: 'Gustavo' });
  const visibleRoster = await store.addRoster({ name: 'Vero Visible', phone: '5491188887777', phoneShared: true }, 'Gustavo');
  const visibleMatch = await store.addPlayer({ id: mid, date: '2026-10-22', capacity: 14 }, { name: 'Vero Visible', phone: '5491188887777', rosterId: visibleRoster, phoneShared: true }, 'Gustavo');
  const hiddenRoster = await store.addRoster({ name: 'Nico Privado', phone: '5491177776666' }, 'Gustavo');
  const hiddenMatch = await store.addPlayer({ id: mid, date: '2026-10-22', capacity: 14 }, { name: 'Nico Privado', phone: '5491177776666', rosterId: hiddenRoster, phoneShared: false }, 'Gustavo');
  const fresh = JSON.parse(mem.get('f7c-test-privacy'));
  assert.equal(fresh.contacts.roster[visibleRoster].visibleToAll, true);
  assert.equal(fresh.contacts.players[visibleMatch].visibleToAll, true);
  assert.equal(fresh.contacts.roster[hiddenRoster].visibleToAll, false);
  assert.equal(fresh.contacts.players[hiddenMatch].visibleToAll, false);
  store.setActor({ uid: 'martin', name: 'Martín' });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(seen.roster.find((r) => r.id === visibleRoster).phone, '5491188887777');
  assert.equal(seen.players.find((p) => p.id === visibleMatch).phone, '5491188887777');
  assert.equal(seen.roster.find((r) => r.id === hiddenRoster).phone, '');
  assert.equal(seen.players.find((p) => p.id === hiddenMatch).phonePrivate, true);
});

test('solo edita el jugador quien lo agregó', async () => {
  const gustavo = { uid: 'gustavo', name: 'Gustavo', role: 'admin' };
  const martin = { uid: 'martin', name: 'Martín' };
  const player = { name: 'Juan', addedBy: 'Gustavo', addedByUid: 'gustavo' };
  assert.equal(canEditPlayer(player, gustavo), true);
  assert.equal(canEditPlayer(player, martin), false);
  assert.equal(canEditPlayer(player, { uid: 'admin', name: 'Gustavo', role: 'admin' }), false);
  const legacy = { name: 'Viejo', addedBy: 'Martín' };
  assert.equal(canEditPlayer(legacy, martin), true);
  assert.equal(canEditPlayer(legacy, gustavo), false);
  assert.equal(canEditPlayer({ name: 'Sin dueño' }, gustavo), false);
  assert.equal(canEditPlayer({ addedBy: 'Martín', addedByUid: 'martin' }, { uid: 'gustavo', name: 'Martín' }), false);
  assert.equal(canEditPlayer({ addedBy: 'Martín' }, { uid: '', name: 'martin' }), true);
  assert.equal(canEditRoster({ createdBy: 'Gustavo', createdByUid: 'gustavo' }, martin), false);
  assert.equal(EDIT_LOCK_TEXT, 'Solo lo puede editar el organizador que lo agregó');

  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  store.key = 'f7c-test-edit-lock';
  store.setActor(gustavo);
  const mid = await store.addMatch({ date: '2026-10-22', time: '21:00', note: '' }, 'Gustavo');
  const pid = await store.addPlayer({ id: mid, date: '2026-10-22', capacity: 14 }, { name: 'Juan Pérez', phone: '5491112345678' }, 'Gustavo');
  const rid = await store.addRoster({ name: 'Juan Pérez', phone: '5491199990000' }, 'Gustavo');
  const waitId = await store.addPlayer({ id: mid, date: '2026-10-22', capacity: 14 }, { name: 'En Espera', phone: '' }, 'Gustavo', { waiting: true });
  store.setActor(martin);
  await assert.rejects(() => store.updatePlayer(pid, { name: 'Juan X' }), /Solo lo puede editar/);
  await assert.rejects(() => store.updatePlayer(pid, { phone: '5491188880000' }), /Solo lo puede editar/);
  await assert.rejects(() => store.updateRoster(rid, { name: 'Otro' }), /Solo lo puede editar/);
  await assert.rejects(() => store.patchRoster(rid, { level: 4 }), /Solo lo puede editar/);
  await store.updatePlayer(pid, { rosterId: rid });
  await store.setPayment(pid, { paid: true, amount: 5000, method: 'efectivo', receivedBy: 'Martín' }, 'Martín');
  await store.promoteFromWaiting(waitId);
  await store.clearTentative(pid);
  const db = JSON.parse(mem.get('f7c-test-edit-lock'));
  assert.equal(db.players[pid].name, 'Juan Pérez');
  assert.equal(db.players[pid].paid, true);
  assert.equal(db.players[pid].rosterId, rid);
  assert.equal(db.players[waitId].waiting, false);
  assert.equal(db.roster[rid].name, 'Juan Pérez');
  assert.equal(db.roster[rid].level, undefined);
  store.setActor(gustavo);
  await store.updatePlayer(pid, { name: 'Juan P.' });
  await store.patchRoster(rid, { level: 6, positions: ['Arquero'] });
  const after = JSON.parse(mem.get('f7c-test-edit-lock'));
  assert.equal(after.players[pid].name, 'Juan P.');
  assert.equal(after.roster[rid].level, 6);
  const orphan = await store.addRoster({ name: 'Sin sello', phone: '' }, 'Gustavo');
  const raw = JSON.parse(mem.get('f7c-test-edit-lock'));
  delete raw.roster[orphan].createdByUid;
  delete raw.roster[orphan].createdBy;
  delete raw.roster[orphan].holders;
  mem.set('f7c-test-edit-lock', JSON.stringify(raw));
  await assert.rejects(() => store.updateRoster(orphan, { name: 'Con sello' }), /Solo lo puede editar/);
});

test('permission-denied de una consulta vieja no reinicia el resto', () => {
  assert.equal(listenDeniedPlan({ code: 'permission-denied', hasHandler: true, retrying: false, deniedRetries: 0 }), 'handler');
  assert.equal(listenDeniedPlan({ code: 'permission_denied', hasHandler: true, retrying: false, deniedRetries: 4 }), 'handler');
  assert.equal(listenDeniedPlan({ code: 'permission-denied', hasHandler: false, retrying: false, deniedRetries: 0 }), 'retry');
  assert.equal(listenDeniedPlan({ code: 'permission-denied', hasHandler: false, retrying: true, deniedRetries: 0 }), 'fail');
  assert.equal(listenDeniedPlan({ code: 'permission-denied', hasHandler: false, retrying: false, deniedRetries: 1 }), 'fail');
  assert.equal(listenDeniedPlan({ code: 'unavailable', hasHandler: true, retrying: false, deniedRetries: 0 }), 'fail');
});

test('el mismo día no vuelve a emitir y repetir el actor tampoco', async () => {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  let n = 0;
  store.subscribe(() => { n += 1; });
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(n, 1);
  store._queryDay = '2026-10-20';
  store.syncDay(new Date('2026-10-20T23:00:00-03:00').getTime());
  assert.equal(n, 1);
  store.syncDay(new Date('2026-10-21T01:00:00-03:00').getTime());
  assert.equal(n, 2);
  store.setActor({ uid: 'u1', name: 'Gustavo' });
  store.setActor({ uid: 'u1', name: 'Gustavo' });
  assert.equal(n, 3);
});

test('sede y jugadores por equipo: 7 es 14, y lo viejo sin datos sigue en Colegiales', async () => {
  assert.deepEqual(matchSize({}), { perTeam: 7, capacity: 14 });
  assert.deepEqual(matchSize({ perTeam: 6 }), { perTeam: 6, capacity: 12 });
  assert.deepEqual(matchSize({ capacity: 1 }), { perTeam: null, capacity: 1 });
  assert.equal(perTeamOf({}), 7);
  assert.equal(perTeamOf({ capacity: 14 }), 7);
  assert.equal(footballLabel({}), 'Fútbol 7');
  assert.equal(footballLabel({ perTeam: 8 }), 'Fútbol 8');
  assert.equal(footballLabel({ capacity: 12 }), 'Fútbol 6');
  assert.equal(footballPhrase({ perTeam: 5 }), 'fútbol 5');
  assert.equal(courtLabel({}), '');
  assert.equal(courtLabel({ court: '3' }), 'Cancha 3');
  assert.equal(courtLabel({ court: 'Cancha 2' }), 'Cancha 2');
  assert.equal(courtLabel({ court: 'cancha' }), 'Cancha');
  assert.equal(courtMark({}), '');
  assert.equal(courtMark({ court: '1' }), 'C1');
  assert.equal(courtMark({ court: 'Cancha 12' }), 'C12');
  assert.equal(courtMark({ court: 'cancha' }), '');
  assert.equal(courtMark({ court: 'norte' }), '');
  assert.equal(courtMark({ court: '3 bis' }), '');
  assert.equal(courtMark({ court: '0' }), '');
  assert.equal(cleanCourt('  12   norte  extra extra extra'), '12 norte extra extra');
  assert.equal(matchCapacity({ capacity: 1 }), 1);
  assert.equal(capacityFor(11), 22);
  assert.equal(venueLabel({}, []), 'Polideportivo Colegiales');
  assert.equal(matchVenueId({}), 'colegiales');
  assert.equal(matchVenueId({ venueId: 'norte' }), 'norte');
  const venues = [
    { id: 'colegiales', name: 'Polideportivo Colegiales', active: true, order: 0 },
    { id: 'norte', name: 'Club Norte', active: false, order: 2 },
  ];
  assert.deepEqual(historyVenueOptions(venues).map((item) => item.id), ['colegiales', 'norte']);
  assert.deepEqual(historyVenueOptions([]).map((item) => item.id), ['colegiales']);
  const past = [{ id: 'a' }, { id: 'b', venueId: 'norte' }, { id: 'c', venueId: 'colegiales' }];
  assert.deepEqual(filterHistoryByVenues(past, null).map((item) => item.id), ['a', 'b', 'c']);
  assert.deepEqual(filterHistoryByVenues(past, ['colegiales']).map((item) => item.id), ['a', 'c']);
  assert.deepEqual(filterHistoryByVenues(past, []).map((item) => item.id), []);
  assert.equal(venueLabel({ venueId: 'norte', venueName: 'Nombre viejo' }, [{ id: 'norte', name: 'Club Norte', active: true, order: 1 }]), 'Club Norte');
  assert.equal(defaultVenueId([], { unreadable: true }), 'colegiales');
  const choices = venueChoices([{ id: 'norte', name: 'Club Norte', active: false, order: 2 }, { id: 'colegiales', name: 'Polideportivo Colegiales', active: true, order: 0 }], { currentId: 'norte' });
  assert.deepEqual(choices.map((item) => item.id), ['colegiales', 'norte']);
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  await store.init();
  const id = await store.addMatch({ date: '2026-10-22', time: '21:00' }, 'Gustavo');
  const db = JSON.parse(mem.get(store.key));
  assert.equal(db.matches[id].venueId, 'colegiales');
  assert.equal(db.matches[id].venueName, 'Polideportivo Colegiales');
  assert.equal(db.matches[id].perTeam, 7);
  assert.equal(db.matches[id].capacity, 14);
  assert.equal(db.matches[id].court, undefined);
  const conCancha = await store.addMatch({ date: '2026-10-23', time: '20:00', court: ' Cancha 4 ' }, 'Gustavo');
  assert.equal(JSON.parse(mem.get(store.key)).matches[conCancha].court, 'Cancha 4');
  await store.updateMatch(conCancha, { court: '' }, 'Gustavo');
  assert.equal(JSON.parse(mem.get(store.key)).matches[conCancha].court, '');
  assert.equal(JSON.parse(mem.get(store.key)).matches[conCancha].price, undefined);
  await store.updateMatch(conCancha, { price: 7500 }, 'Gustavo');
  assert.equal(JSON.parse(mem.get(store.key)).matches[conCancha].price, 7500);
  await store.updateMatch(conCancha, { price: 1.5 }, 'Gustavo');
  assert.equal(JSON.parse(mem.get(store.key)).matches[conCancha].price, 7500);
  assert.equal(db.venues.colegiales.name, 'Polideportivo Colegiales');
  const norte = await store.addVenue('Club Norte');
  await store.updateVenue(norte, { name: 'Club Norte Sur' });
  await assert.rejects(() => store.addVenue('club norte sur'), /sedes/);
  await store.updateVenue(norte, { active: false });
  assert.equal(JSON.parse(mem.get(store.key)).venues[norte].active, false);
  const tight = await store.addMatch({ date: '2026-10-30', time: '19:00', capacity: 1 }, 'Gustavo');
  assert.equal(JSON.parse(mem.get(store.key)).matches[tight].capacity, 1);
  assert.equal(JSON.parse(mem.get(store.key)).matches[tight].perTeam, undefined);
});

test('no se cancela un partido que ya entró al historial', async () => {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  const played = await store.addMatch({ date: '2026-10-11', time: '19:00', note: 'Viejo' }, 'Gustavo');
  const ahead = await store.addMatch({ date: '2099-11-20', time: '21:00', note: 'Futuro' }, 'Gustavo');
  await assert.rejects(() => store.updateMatch(played, { cancelled: true, notes: 'Se suspendió' }, 'Gustavo'), /ya se jugó/);
  await store.updateMatch(played, { notes: 'Se puede anotar' }, 'Gustavo');
  await store.updateMatch(ahead, { cancelled: true, notes: 'Lluvia' }, 'Gustavo');
  const db = JSON.parse(mem.get(store.key));
  assert.equal(db.matches[played].cancelled, undefined);
  assert.equal(db.matches[played].notes, 'Se puede anotar');
  assert.equal(db.matches[ahead].cancelled, true);
});

test('se anotó con queda en el jugador y se puede cambiar sin tocar el nombre', async () => {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  store.setActor({ uid: 'gustavo', name: 'Gustavo' });
  const id = await store.addMatch({ date: '2026-10-22', time: '21:00' }, 'Gustavo');
  const pid = await store.addPlayer({ id, date: '2026-10-22', capacity: 14 }, { name: 'Juan Pérez', phone: '' }, 'Gustavo');
  let player = JSON.parse(mem.get(store.key)).players[pid];
  assert.equal(player.signedUpWith, 'gustavo');
  assert.equal(player.signedUpWithName, 'Gustavo');
  store.setActor({ uid: 'martin', name: 'Martín' });
  await store.updatePlayer(pid, { signedUpWith: 'martin', signedUpWithName: 'Martín' });
  player = JSON.parse(mem.get(store.key)).players[pid];
  assert.equal(player.name, 'Juan Pérez');
  assert.equal(player.signedUpWith, 'martin');
  assert.equal(player.signedUpWithName, 'Martín');
  const amigo = await store.addPlayer({ id, date: '2026-10-22', capacity: 14 }, {
    name: 'Invitado 1', phone: '', invitedBy: pid, signedUpWith: 'gustavo', signedUpWithName: 'Gustavo',
  }, 'Martín');
  const guest = JSON.parse(mem.get(store.key)).players[amigo];
  assert.equal(guest.signedUpWith, 'gustavo');
  assert.equal(guest.signedUpWithName, 'Gustavo');
});

test('estadísticas: cobrado contra lo que correspondía, por mes y por año', () => {
  const match = { id: 'm1', date: '2026-10-15', time: '21:00', price: 5000 };
  const other = { id: 'm2', date: '2026-11-02', time: '19:00', price: 5000 };
  const cancelled = { id: 'm3', date: '2026-10-15', time: '18:00', price: 5000, cancelled: true };
  const players = [
    { id: 'a', matchId: 'm1', name: 'Ana', phone: '5491111111111', paid: true, amount: 5000, method: 'efectivo', receivedBy: 'Gustavo', confirmed: 'si', goals: 2 },
    { id: 'b', matchId: 'm1', name: 'Beto', phone: '5491122222222', paid: true, cash: 0, transfer: 3000, transferTo: 'Martín', pendingTransfer: 2000, pendingTo: 'Martín', confirmed: 'no', goals: 0 },
    { id: 'c', matchId: 'm1', name: 'Ciro', waiting: true },
    { id: 'd', matchId: 'm2', name: 'Ana', phone: '5491111111111', paid: true, amount: 5000, method: 'transferencia', receivedBy: 'Gustavo' },
    { id: 'e', matchId: 'm3', name: 'Dano', paid: true, amount: 5000, method: 'efectivo', receivedBy: 'Gustavo' },
  ];
  const matches = [match, other, cancelled];
  const take = matchTake({ match, players, matches, prices: null });
  assert.equal(take.main, 2);
  assert.equal(take.waiting, 1);
  assert.equal(take.noShows, 1);
  assert.equal(take.goals, 2);
  assert.equal(take.goalsTracked, true);
  assert.equal(take.players, 3);
  assert.equal(take.expected, 10000);
  assert.equal(take.collected, 8000);
  assert.equal(take.pending, 2000);
  assert.equal(take.byOrganizer.find((row) => row.name === 'Gustavo').amount, 5000);
  assert.equal(take.byOrganizer.find((row) => row.name === 'Martín').amount, 3000);
  assert.equal(take.byMethod.find((row) => row.kind === 'cash').amount, 5000);
  assert.equal(take.byMethod.find((row) => row.kind === 'transfer').amount, 3000);
  const played = new Date('2026-11-16T12:00:00-03:00');
  const months = periodBuckets({ matches, players, prices: null, grain: 'month', now: played });
  const oct = months.find((row) => row.key === '2026-10');
  assert.equal(oct.matches, 1);
  assert.equal(oct.cancelled, 1);
  assert.equal(oct.players, 3);
  assert.equal(oct.collected, 8000);
  const nov = months.find((row) => row.key === '2026-11');
  assert.equal(nov.matches, 1);
  assert.equal(nov.players, 1);
  assert.equal(nov.collected, 5000);
  const year = periodBuckets({ matches, players, prices: null, grain: 'year', now: played });
  assert.equal(year[0].key, '2026');
  assert.equal(year[0].matches, 2);
  assert.equal(year[0].players, 3);
  assert.equal(year[0].collected, 13000);
  const gone = matchTake({ match: cancelled, players, matches, prices: null });
  assert.equal(gone.collected, 0);
  assert.equal(gone.expected, 0);
  assert.equal(gone.main, 1);
  assert.deepEqual(countedGoals([{ goals: 1 }, { goals: 0 }, {}]), { tracked: true, goals: 1 });
  assert.deepEqual(countedGoals([{}]), { tracked: false, goals: 0 });
});

test('el registro copia quién podía editar y separa los pagos', () => {
  setDefaultLogStaff([]);
  assert.deepEqual(editorsOf({ viewers: ['*'], adders: ['*'] }), []);
  assert.deepEqual(editorsOf({ viewers: ['*'], adders: ['*'], createdByUid: 'g' }, 'z'), ['g', 'z']);
  assert.deepEqual(editorsOf({ viewers: ['*'], adders: ['b'] }), ['b']);
  assert.deepEqual(editorsOf({ viewers: ['a', 'b'], adders: ['b'], createdByUid: 'a' }, 'z'), ['a', 'b', 'z']);
  assert.deepEqual(editorsOf({ viewers: ['v'], adders: ['adder'], createdByUid: 'c' }, 'z'), ['v', 'adder', 'c', 'z']);
  const staff = ['g', 'm'];
  assert.deepEqual(editorsOf({ viewers: ['*'], adders: ['*'] }, '', staff), ['g', 'm']);
  assert.deepEqual(editorsOf({ viewers: ['*'], adders: ['*'], createdByUid: 'g' }, 'z', staff), ['g', 'z', 'm']);
  assert.deepEqual(editorsOf({ viewers: ['*'], adders: ['b'] }, '', staff), ['b', 'g', 'm']);
  assert.deepEqual(editorsOf({ viewers: ['a', 'b'], adders: ['b'], createdByUid: 'a' }, 'z', staff), ['a', 'b', 'z']);
  assert.deepEqual(editorsOf({ viewers: ['*'] }, 'z', [
    { uid: 'g', role: 'admin' },
    { uid: 'h', role: 'organizer', active: false },
    { uid: 'm', role: 'organizer' },
  ]), ['z', 'g', 'm']);
  const pub = { id: 'pub', viewers: ['*'], adders: ['*'], createdByUid: 'gus' };
  const star = { matchId: 'pub', editors: ['*'], actorUid: 'martin', section: 'partidos' };
  const starPay = { matchId: 'pub', editors: ['*'], actorUid: 'martin', section: 'pagos' };
  const otherAlta = { matchId: 'pub', editors: ['*'], actorUid: 'gus', section: 'partidos' };
  assert.equal(canSeeLog(otherAlta, 'martin', [pub]), true);
  assert.equal(canSeeLog(otherAlta, 'gus', [pub]), true);
  assert.equal(canSeeLog(otherAlta, 'martin', []), false);
  assert.equal(canSeeLog(star, 'martin', [pub]), true);
  assert.equal(canSeeLog(starPay, 'martin', []), true);
  assert.equal(canSeeLog(star, 'otro', []), false);
  const staffed = { id: 'pub', viewers: ['*'], adders: ['martin'], createdByUid: 'gus' };
  assert.equal(canSeeLog(otherAlta, 'martin', [staffed]), true);
  assert.deepEqual(playerLogFields({ name: 'Invitado 1', invitedBy: 'h', invitedByName: 'Juan' }, []), {
    playerName: 'Invitado 1',
    hostName: 'Juan',
  });
  const before = { paid: true, split: true, cash: 1000, transfer: 0, fromCredit: 0 };
  const after = { paid: true, split: true, cash: 0, transfer: 2500, fromCredit: 500 };
  const lines = paymentLines(before, after);
  assert.deepEqual(lines.map((line) => line.type + ':' + line.method + ':' + line.amount), [
    'pago borrado:efectivo:1000',
    'pago:transferencia:2500',
    'pago:credito:500',
  ]);
  const edited = matchEditDetail(
    { date: '2026-10-19', time: '21:00', price: 5000, venueId: 'a', venueName: 'Colegiales' },
    { date: '2026-10-19', time: '22:00', price: 4000, venueId: 'b', venueName: 'Nueva' },
  );
  assert.match(edited, /Horario/);
  assert.match(edited, /Precio/);
  assert.match(edited, /Sede/);
  const week = weekRange(new Date('2026-10-19T13:00:00-03:00'));
  assert.deepEqual(week, { from: '2026-09-29', to: '2026-10-19' });
  assert.equal(inLogRange({ at: Date.parse('2026-09-29T00:00:00-03:00') }, week), true);
  assert.equal(inLogRange({ at: Date.parse('2026-09-28T23:00:00-03:00') }, week), false);
  assert.equal(inLogRange({ at: Date.parse('2026-10-19T12:00:00-03:00'), matchDate: '2026-11-15' }, week), true);
  const actor = { uid: 'g', name: 'Gustavo' };
  const early = pagoEntry(actor, { id: 'm1', date: '2026-10-19', time: '21:00', venueName: 'Polideportivo Colegiales' }, [], { name: 'Ana', matchId: 'm1' }, [], { type: 'pago', method: 'efectivo', amount: 2000 });
  const late = pagoEntry(actor, { id: 'm2', date: '2026-10-19', time: '22:30', venueName: 'Polideportivo Colegiales' }, [], { name: 'Ana', matchId: 'm2' }, [], { type: 'pago', method: 'credito', amount: 1500 });
  assert.equal(pagoMatchText(early), 'Lunes 19/10 · 21:00 · Polideportivo Colegiales');
  assert.match(logText(early), /Lunes 19\/10 · 21:00 · Polideportivo Colegiales · Ana · Efectivo \$2\.000/);
  assert.match(logText(late), /Lunes 19\/10 · 22:30 · Polideportivo Colegiales · Ana · Crédito \$1\.500/);
  assert.equal(logText(early).includes('22:30'), false);
  const load = pagoEntry(actor, null, [], { name: 'Ana' }, [], { type: 'crédito cargado', method: 'credito', amount: 8000 });
  assert.equal(pagoMatchText(load), 'Carga de crédito');
  assert.equal(logText(load), 'Carga de crédito · Ana · Crédito $8.000');
  const returned = pagoEntry(actor, null, [], { name: 'Ana' }, [], { type: 'devolución de crédito', method: 'credito', amount: 1000, solo: true });
  assert.equal(pagoMatchText(returned), 'Devolución de crédito');
  assert.equal(logText(returned), 'Devolución de crédito · Ana · Crédito $1.000');
  assert.equal(returned.section, 'pagos');
  assert.deepEqual(returned.editors, ['g']);
  assert.equal(pagoMatchText({ section: 'pagos', type: 'pago', matchLabel: '', matchDate: '2026-10-18', matchTime: '18:00' }), 'Domingo 18/10 · 18:00');
  assert.equal(pagoMatchText({ section: 'pagos', type: 'pago', matchId: 'gone', matchLabel: '' }), 'Partido');
  assert.equal(pagoMatchText({ ...early, matchLabel: early.matchLabel }), early.matchLabel);
  const day = { id: 'm1', date: '2026-10-19', time: '21:00', venueName: 'Polideportivo Colegiales' };
  const cash = pagoEntry(actor, day, [], { name: 'Ana', cashTo: 'Martín', transferTo: 'Gustavo' }, [], { type: 'pago', method: 'efectivo', amount: 2000 });
  assert.equal(cash.paidTo, 'Martín');
  const splitPay = paymentLines(
    { cash: 0, transfer: 0, fromCredit: 0 },
    { cash: 0, transfer: 3000, fromCredit: 0, transferParts: [{ to: 'Gustavo', amount: 1000 }, { to: 'Martín', amount: 2000 }] },
  );
  assert.equal(splitPay.length, 1);
  assert.equal(splitPay[0].paidTo, 'Gustavo · Martín');
  const editedPay = paymentLines({ cash: 2000, cashTo: 'Martín' }, { cash: 2000, cashTo: 'Gustavo' });
  assert.equal(editedPay[0].type, 'pago editado');
  assert.equal(editedPay[0].paidTo, 'Martín → Gustavo');
  const autoPay = paymentLines({ fromCredit: 0 }, { fromCredit: 4500, creditTo: 'Gustavo', autoCredit: true });
  assert.equal(autoPay[0].type, 'crédito automático');
  assert.equal(autoPay[0].amount, 4500);
  const autoBack = paymentLines({ fromCredit: 4500, creditTo: 'Gustavo', autoCredit: true }, { fromCredit: 0, autoCredit: null });
  assert.equal(autoBack[0].type, 'crédito devuelto');
  assert.equal(logText({ section: 'pagos', type: 'crédito automático', method: 'credito', amount: 4500, playerName: 'Ana', matchLabel: 'Viernes 30/10 · 18:00' }), 'Viernes 30/10 · 18:00 · Ana · Crédito automático $4.500');
  assert.equal(autoCreditTake(5000, 3000).pay, 3000);
  assert.equal(autoCreditTake(5000, 3000).left, 2000);
  assert.equal(autoCreditTake(0, 3000).pay, 0);
  assert.equal(autoCreditExcess({ received: 5000, fromCredit: 5000, auto: true, share: 4500 }), 500);
  assert.equal(autoCreditExcess({ received: 5000, fromCredit: 200, auto: true, share: 4500 }), 200);
  assert.equal(autoCreditExcess({ received: 5000, fromCredit: 5000, auto: false, share: 4500 }), 0);
  assert.equal(autoCreditExcess({ received: 3000, fromCredit: 3000, auto: true, share: 4500 }), 0);
  assert.equal(paymentRecord({ paid: true, split: true, cash: 0, transfer: 0, pendingTransfer: 0, fromCredit: 4500, creditTo: 'Gustavo', autoCredit: true }, 'Gustavo').patch.autoCredit, true);
  assert.equal(paymentRecord({ paid: true, split: true, cash: 5000, transfer: 0, pendingTransfer: 0, fromCredit: 0, cashTo: 'Gustavo' }, 'Gustavo').patch.autoCredit, null);
  const deletedPay = paymentLines({ cash: 2000, cashTo: 'Martín' }, { cash: 0, cashTo: null });
  assert.equal(logText({ section: 'pagos', type: 'Anulado', method: 'transferencia', amount: 5000, playerName: 'Ana', matchLabel: 'Martes 20/10 · 21:00' }), 'Martes 20/10 · 21:00 · Ana · Transferencia $5.000');
  assert.equal(deletedPay[0].type, 'pago borrado');
  assert.equal(deletedPay[0].paidTo, 'Martín → nadie');
  const creditLine = pagoEntry(actor, day, [], { name: 'Ana', creditTo: 'Gustavo' }, [], { type: 'pago', method: 'credito', amount: 500 });
  assert.equal(creditLine.paidTo, 'Gustavo');
  const solo = pagoEntry({ uid: 'gus', name: 'Gustavo' }, { id: 'm', date: '2026-10-19', time: '21:00', viewers: ['*'], adders: ['*'] }, [], { name: 'Ana' }, [], { type: 'crédito cargado', method: 'credito', amount: 8000, solo: true });
  assert.deepEqual(solo.editors, ['gus']);
  assert.equal(solo.matchLabel, '');
  assert.equal(pagoMatchText(solo), 'Carga de crédito');
  assert.equal(solo.paidTo, 'Gustavo');
  assert.equal(canSeeLog(solo, 'otro'), false);
  assert.equal(canSeeLog(solo, 'gus'), true);
});

test('devolver crédito acepta hasta el saldo y no el cero', () => {
  assert.equal(creditAvailableLine({ organizerName: 'Gus', amount: 3000 }), 'Crédito con Gus: $3.000');
  assert.equal(creditAvailableLine({ organizerName: 'Gustavo', amount: 0 }), 'Crédito con Gustavo: $0');
  assert.equal(creditAvailableLine({ amount: 500 }), 'Crédito: $500');
  assert.equal(creditReturnPlan(0, 0).ok, false);
  assert.equal(creditReturnPlan(0, 3000).error, 'Poné el monto.');
  assert.deepEqual(creditReturnPlan(1000, 3000), { ok: true, amount: 1000 });
  assert.deepEqual(creditReturnPlan(3000, 3000), { ok: true, amount: 3000 });
  assert.equal(creditReturnPlan(3000.004, 3000).ok, true);
  const over = creditReturnPlan(3001, 3000);
  assert.equal(over.ok, false);
  assert.match(over.error, /Supera el crédito disponible \(\$3\.000\)/);
  assert.equal(creditReturnPlan(-1, 3000).ok, false);
  assert.equal(creditReturnPlan(Number.NaN, 3000).ok, false);
});

test('el saldo que queda suma a lo cobrado y la devolución lo baja', () => {
  const players = [{
    id: 'ana', name: 'Ana', paid: true, cash: 5000, transfer: 0, pendingTransfer: 0, fromCredit: 0, cashTo: 'Gustavo',
  }];
  const held = [{ personKey: 'p:ana', organizerUid: 'gus', organizerName: 'Gustavo', amount: 5000, name: 'Ana' }];
  const before = organizerTotals(players, held).find((row) => row.name === 'Gustavo');
  assert.equal(before.collected, 10000);
  const after = organizerTotals(players, [{ ...held[0], amount: 0 }]).find((row) => row.name === 'Gustavo');
  assert.equal(after.collected, 5000);
  const other = organizerTotals(players, [{ personKey: 'p:ana', organizerUid: 'mar', organizerName: 'Martín', amount: 5000 }]);
  assert.equal(other.find((row) => row.name === 'Gustavo').collected, 5000);
  assert.equal(other.find((row) => row.name === 'Martín').collected, 5000);
  const ledger = paymentLedger({
    name: 'Ana', players, matches: [], credits: held, creditKeys: ['p:ana'],
  });
  assert.equal(ledger.total, 10000);
  assert.equal(ledger.byOrganizer.find((row) => row.name === 'Gustavo').amount, 10000);
  const returned = paymentLedger({
    name: 'Ana', players, matches: [], credits: [{ ...held[0], amount: 0 }], creditKeys: ['p:ana'],
  });
  assert.equal(returned.total, 5000);
  const martin = paymentLedger({
    name: 'Ana', players, matches: [], organizer: 'Martín',
    credits: held, creditKeys: ['p:ana'],
  });
  assert.equal(martin.total, 0);
});

test('el pase retroactivo recorre primero el partido más viejo', () => {
  const now = Date.parse('2026-10-19T13:00:00-03:00');
  const prices = { matchPrice: 5000, promo2Price: 9000, promo3Price: 12000 };
  const matches = [
    { id: 'past', date: '2026-10-16', time: '18:00', price: 5000 },
    { id: 'old', date: '2026-11-01', time: '18:00', price: 5000 },
    { id: 'late', date: '2026-11-01', time: '21:00', price: 5000 },
    { id: 'next', date: '2026-11-02', time: '18:00', price: 5000 },
    { id: 'cancel', date: '2026-11-03', time: '18:00', price: 5000, cancelled: true },
    { id: 'waitm', date: '2026-11-04', time: '18:00', price: 5000 },
  ];
  const players = [
    { id: 'p-past', matchId: 'past', name: 'Ana', signedUpWith: 'gus' },
    { id: 'p-next', matchId: 'next', name: 'Ana', signedUpWith: 'gus' },
    { id: 'p-late', matchId: 'late', name: 'Ana', signedUpWith: 'gus' },
    { id: 'p-old', matchId: 'old', name: 'Ana', signedUpWith: 'gus' },
    { id: 'p-cancel', matchId: 'cancel', name: 'Ana', signedUpWith: 'gus' },
    { id: 'p-wait', matchId: 'waitm', name: 'Ana', signedUpWith: 'gus', waiting: true },
    { id: 'p-free', matchId: 'next', name: 'Libre', signedUpWith: 'gus', freePlay: true },
    { id: 'p-other', matchId: 'old', name: 'Otro', signedUpWith: 'martin' },
    { id: 'p-paid', matchId: 'next', name: 'Pago', signedUpWith: 'gus', paid: true, cash: 5000, transfer: 0, pendingTransfer: 0, fromCredit: 0 },
    { id: 'p-partial', matchId: 'old', name: 'Parcial', signedUpWith: 'gus', paid: true, cash: 2000, transfer: 0, pendingTransfer: 0, fromCredit: 0 },
    { id: 'legacy', matchId: 'next', name: 'Viejo', addedBy: 'Gustavo' },
  ];
  assert.equal(amountOwed(players.find((item) => item.id === 'p-old'), { players, matches, prices }), 4500);
  assert.deepEqual(retroactiveCreditIds({ players, matches, prices, organizerUid: 'gus', now }), ['p-old', 'p-partial', 'p-late', 'p-next']);
  assert.deepEqual(retroactiveCreditIds({
    players: [{ id: 'legacy', matchId: 'next', name: 'Viejo', addedBy: 'Gustavo' }],
    matches, prices, organizerUid: 'gus', now,
    organizerOf: (player) => (player.addedBy === 'Gustavo' ? 'gus' : ''),
  }), ['legacy']);
  assert.equal(autoCreditPassKey('abc'), 'f7c-auto-credit-pass:abc');
  assert.equal(autoCreditPassKey(''), '');
});

test('el error del backup nombra la colección y el documento', () => {
  assert.equal(BACKUP_WRITE_BATCH, 1);
  const denied = Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' });
  const write = backupWriteError({ kind: 'set', segments: ['players', 'ana'] }, denied);
  assert.match(write.message, /guardar players\/ana/);
  assert.match(write.message, /Firebase rechazó el permiso/);
  assert.equal(/missing or insufficient permissions/i.test(write.message), false);
  const read = backupReadError('links', denied);
  assert.match(read.message, /leer Links \(links\)/);
  const del = backupWriteError({ kind: 'delete', segments: ['matches', 'x'] }, denied);
  assert.match(del.message, /borrar matches\/x/);
  const bare = backupSurfaceMessage(denied, 'No se pudo cargar el backup.');
  assert.equal(/missing or insufficient permissions/i.test(bare), false);
  assert.match(bare, /Firebase rechazó el permiso/);
  assert.equal(backupSurfaceMessage(write, 'fallback'), write.message);
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  const version = sw.match(/const VERSION = '([^']+)'/)[1];
  assert.equal(version, 'f7c-v354');
  assert.equal(/\b(?:confirm|alert|prompt)\s*\(/.test(app), false);
  assert.match(app, /class="slot-actions">\$\{wa\}\$\{pay\}/);
  assert.match(css, /#slots \.slot-actions \{ display: flex; flex-direction: column/);
  assert.match(app, new RegExp(`const APP_VERSION = '${version}'`));
  assert.equal(/input\.select\(/.test(app), false);
  assert.match(app, /id="app-version">Versión \$\{APP_VERSION\}/);
  assert.ok(app.indexOf('${noPlaySection(m, readOnly)}') < app.indexOf('${usualSection(m)}'), 'No jugó pero pagó queda arriba de Suelen anotarse');
  assert.equal(app.includes('Crear cuenta de administrador'), false);
  assert.match(readFileSync(new URL('../js/auth.js', import.meta.url), 'utf8'), /async registerAdmin\(/);
});

test('el enlace pide los partidos de ese organizador, sábado incluido', async () => {
  const store = new FirebaseStore();
  store._shareToken = 'tokendegustavolargo1234';
  store._queryDay = '2026-11-18';
  const calls = [];
  store.fs = {
    doc(_db, col, id) { return { path: `${col}/${id}` }; },
    collection(_db, col) { return { path: col }; },
    query(ref, ...parts) { return { path: ref.path, parts }; },
    where(field, op, value) { return { field, op, value }; },
    orderBy(field, dir) { return { orderBy: field, dir }; },
    limit(n) { return { limit: n }; },
    onSnapshot(ref, nextOrOpts, maybeNext) {
      const next = typeof nextOrOpts === 'function' ? nextOrOpts : maybeNext;
      calls.push(ref);
      queueMicrotask(() => {
        if (String(ref.path).startsWith('shareTokens/')) next({ exists: () => true, id: 'tokendegustavolargo1234', data: () => ({ uid: 'gus', name: 'Gustavo' }), metadata: { fromCache: false } });
        else if (String(ref.path).startsWith('roster/')) next({ exists: () => true, id: 'ficha', data: () => ({ name: 'Jeremi' }) });
        else next({ docs: [], metadata: { fromCache: false } });
      });
      return () => {};
    },
  };
  store._listenGuest('ficha');
  await new Promise((resolve) => setTimeout(resolve, 20));
  const matchQueries = calls.filter((ref) => ref.path === 'matches');
  assert.equal(matchQueries.length, 2);
  assert.ok(matchQueries[1].parts.some((part) => part.field === 'viewers' && part.value === '*'));
  const openQuery = matchQueries[0];
  // v309: el enlace pide los partidos de ese organizador por el token (playerKey), no por uid.
  assert.ok(openQuery.parts.some((part) => part.field === 'playerKey' && part.op === '==' && part.value === 'tokendegustavolargo1234'));
  assert.equal(openQuery.parts.some((part) => part.field === 'viewers'), false);
  assert.equal(openQuery.parts.some((part) => part.field === 'createdByUid'), false);
  assert.ok(openQuery.parts.some((part) => part.field === 'date' && part.op === '>=' && part.value === '2026-11-18'));
  assert.ok(openQuery.parts.some((part) => part.field === 'date' && part.op === '<=' && part.value === '2026-12-01'));
  assert.equal(openQuery.parts.some((part) => part.limit), false);
});

test('la ficha sin sesión arranca Firebase aunque no haya avisos', async () => {
  assert.equal(trialConfig.projectId, 'mis-partidos-prueba');
  assert.equal(trialVapid, '');
  assert.match(readFileSync(new URL('../config.js', import.meta.url), 'utf8'), /export const FCM_VAPID_KEY = "BKNoip09mUq7FatPuHdXl6zDiguKnlYQEgwPAorMNeb7Sjugo1tYH0dbGtybo4GZuiXyz4AvB4o6kUasUOqTqL8";/);
  assert.equal(productionConfig.projectId, 'futbol-partidos');
  const prev = globalThis.location;
  globalThis.location = { pathname: '/futbol-colegiales/prueba/', origin: 'https://gustavofarg-hash.github.io' };
  try {
    const push = await registerOrganizerPush({ savePushToken() { throw new Error('no hay token'); } });
    assert.deepEqual(push, { ok: false, reason: 'no-notification' });
    assert.equal(playerPushAvailable(), true);
    const playerPush = await registerPlayerPush({ savePlayerPushToken() { throw new Error('no hay token'); } }, 'ficha');
    assert.deepEqual(playerPush, { ok: false, reason: 'no-notification' });
    assert.equal(iosPushHint(), '');
    globalThis.location = { pathname: '/futbol-colegiales/', origin: 'https://gustavofarg-hash.github.io' };
    const production = await registerOrganizerPush({ savePushToken() { throw new Error('no hay token'); } });
    assert.deepEqual(production, { ok: false, reason: 'no-notification' });
    const productionPlayer = await registerPlayerPush({ savePlayerPushToken() { throw new Error('no hay token'); } }, 'ficha');
    assert.deepEqual(productionPlayer, { ok: false, reason: 'no-notification' });
  } finally {
    if (prev === undefined) delete globalThis.location;
    else globalThis.location = prev;
  }
  const store = new FirebaseStore();
  store._unsubs = undefined;
  const calls = [];
  store.fs = {
    doc(_db, col, id) { return { path: `${col}/${id}` }; },
    collection(_db, col) { return { path: col }; },
    query(ref, ...parts) { return { path: ref.path, parts }; },
    where(field, op, value) { return { field, op, value }; },
    orderBy(field, dir) { return { orderBy: field, dir }; },
    limit(n) { return { limit: n }; },
    onSnapshot(ref, next) {
      calls.push(ref);
      queueMicrotask(() => {
        if (String(ref.path).startsWith('roster/')) next({ exists: () => true, id: 'NZpoLFKUUh044kfNGSmR', data: () => ({ name: 'Ángel', holders: ['org'] }) });
        else next({ docs: [], metadata: { fromCache: false } });
      });
      return () => {};
    },
  };
  assert.equal(store.fs.getMessaging, undefined);
  store._listenGuest('NZpoLFKUUh044kfNGSmR');
  assert.equal(store._unsubs.length, 4);
  store.listenAsGuest('NZpoLFKUUh044kfNGSmR');
  assert.equal(store._unsubs.length, 4);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.deepEqual(calls.map((ref) => ref.path), ['matches', 'roster/NZpoLFKUUh044kfNGSmR', 'confirmSeen', 'players']);
  const matchQuery = calls.find((ref) => ref.path === 'matches');
  assert.equal(matchQuery.parts.some((part) => part.field === 'createdByUid'), false);
  assert.equal(matchQuery.parts.some((part) => part.field === 'playerVisible' && part.value === true), true); // v314
  assert.ok(matchQuery.parts.some((part) => part.field === 'viewers' && part.value === '*'));
  assert.ok(matchQuery.parts.some((part) => part.field === 'date' && part.op === '>='));
  assert.ok(matchQuery.parts.some((part) => part.field === 'date' && part.op === '<='));
  assert.equal(matchQuery.parts.some((part) => part.limit), false);
  const playerQuery = calls.find((ref) => ref.path === 'players');
  assert.ok(playerQuery.parts.some((part) => part.field === 'rosterId' && part.value === 'NZpoLFKUUh044kfNGSmR'));
  assert.equal(playerQuery.parts.some((part) => part.field === 'viewers' && part.op === 'array-contains-any'), false);
  assert.equal(store.state.roster[0].name, 'Ángel');
  assert.equal(store.serverOk, true);
  const before = calls.length;
  store.setActor(null);
  assert.equal(calls.length, before);
  assert.equal(store._guest, true);
  const organizer = new FirebaseStore();
  organizer._unsubs = undefined;
  organizer._stop();
  assert.deepEqual(organizer._unsubs, []);
});

test('el service worker revalida la app y no mezcla las cachés', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.equal(/\baddAll\s*\(/.test(sw), false);
  assert.match(sw, /new Request\(url, \{ cache: 'reload' \}\)/);
  assert.match(sw, /cache: 'no-cache'/);
  assert.match(sw, /if \(!TRIAL && url\.origin === self\.location\.origin && url\.pathname\.includes\('\/prueba\/'\)\) return;/);
  assert.match(sw, /projectId: 'futbol-partidos'/);
  assert.match(sw, /projectId: 'mis-partidos-prueba'/);
  assert.equal(readFileSync(new URL('../js/push.js', import.meta.url), 'utf8').includes('not-trial'), false);
  assert.match(sw, /TRIAL \? key\.startsWith\('prueba-'\) : !key\.startsWith\('prueba-'\)/);
  const firebase = sw.split('if (firebaseSdk)')[1].split('// App propia')[0];
  assert.equal(firebase.includes("cache: 'no-cache'"), false);
  assert.match(firebase, /caches\.match\(req\)/);
  assert.match(app, /updateViaCache: 'none'/);
  assert.match(app, /reg\.update\(\)/);
  assert.match(app, /visibilitychange/);
  assert.equal(app.includes('resolvePlayerShort'), false);
  assert.match(app, /if \(await copyText\(url\)\)/);
});

test('un tap elige y un desliz no', () => {
  assert.equal(tapChose({ dx: 0, dy: 0 }), true);
  assert.equal(tapChose({ dx: 9, dy: 0 }), true);
  assert.equal(tapChose({ dx: 6, dy: 8 }), true);
  assert.equal(tapChose({ dx: 11, dy: 0 }), false);
  assert.equal(tapChose({ dx: 8, dy: 8 }), false);
  assert.equal(tapChose({ dx: 0, dy: 0, scrolled: true }), false);
  assert.equal(tapChose({ dx: 4, dy: 3, scrolled: true }), false);
});

test('un aviso es de otro organizador y solo si podés ver el partido', () => {
  const entries = [
    { id: '1', section: 'partidos', type: 'alta', actorUid: 'martin', actorName: 'Martín', playerName: 'Ana', matchId: 'pub', matchLabel: 'Martes 01/12 · 21:00', at: 20, editors: ['*'] },
    { id: '2', section: 'partidos', type: 'alta', actorUid: 'gustavo', actorName: 'Gustavo', playerName: 'Ana', matchId: 'pub', matchLabel: 'Martes 01/12 · 21:00', at: 21, editors: ['*'] },
    { id: '3', section: 'partidos', type: 'nuevo partido', actorUid: 'martin', actorName: 'Martín', matchId: 'solo', matchLabel: 'Miércoles 02/12 · 18:00', at: 22, editors: ['martin'] },
    { id: '4', section: 'partidos', type: 'baja', actorUid: 'martin', actorName: 'Martín', playerName: 'Ana', matchId: 'pub', matchLabel: 'Martes 01/12 · 21:00', at: 23, editors: ['*'] },
    { id: '5', section: 'pagos', type: 'pago', actorUid: 'martin', actorName: 'Martín', matchId: 'pub', at: 24, editors: ['*'] },
  ];
  const matches = [
    { id: 'pub', viewers: ['*'], createdByUid: 'gustavo' },
    { id: 'solo', viewers: ['martin'], adders: ['martin'], createdByUid: 'martin' },
  ];
  const notes = activityNotices(entries, { uid: 'gustavo', since: 10, matches });
  assert.deepEqual(notes.map((item) => item.id), ['4', '1']);
  assert.match(activityNoticeText(notes[0]), /Martín dio de baja a Ana/);
  assert.match(activityNoticeText(notes[1]), /Martín anotó a Ana/);
  assert.equal(activityNotices(entries, { uid: 'gustavo', since: 10, matches: [] }).some((item) => item.id === '3'), false);
});

test('la carga muestra el avance y deja el aviso de éxito hasta cerrarlo', async () => {
  assert.equal(BACKUP_LOADED_OK, 'Todos los datos fueron cargados con éxito');
  assert.equal(backupProgressText(120, 950), 'Cargando… 120/950');
  assert.equal(backupProgressText(0, 0), 'Cargando…');
  assert.equal(backupProgressText(5, 3), 'Cargando… 3/3');
  assert.equal(resetProgressText(0, 0), 'Buscando datos…');
  assert.equal(resetProgressText(2, 10), 'Borrando… 2/10');
  assert.equal(resetProgressText(12, 4), 'Borrando… 4/4');
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  assert.match(app, /status\.textContent = BACKUP_LOADED_OK/);
  assert.match(app, /toast\(BACKUP_LOADED_OK, 0\)/);
  assert.doesNotMatch(app, /importDatabase\(payload\)\.then\(\(\) => \{\s*closeSheet\(\)/);
  assert.match(css, /\.backup-ok[\s\S]*color:\s*var\(--green\)/);
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const demo = createDemoStore();
  demo.key = 'f7c-test-progress';
  demo.setActor({ uid: 'gustavo', name: 'Gustavo', role: 'admin' });
  const backup = buildBackup({
    matches: { a: { date: '2026-11-02', time: '21:00' }, b: { date: '2026-11-03', time: '21:00' } },
    players: { p1: { name: 'Ana', matchId: 'a' } },
  }, new Date('2026-10-27T18:05:30Z'));
  const steps = [];
  await demo.importDatabase(backup, (progress) => steps.push(`${progress.done}/${progress.total}`));
  assert.deepEqual(steps, ['0/3', '3/3']);

  const store = new FirebaseStore();
  store.actor = { uid: 'admin-uid', name: 'Gustavo', role: 'admin' };
  store.db = {};
  const commits = [];
  store.fs = {
    Timestamp: class Timestamp { constructor(seconds, nanoseconds) { this.seconds = seconds; this.nanoseconds = nanoseconds; } },
    writeBatch() {
      const batch = [];
      return {
        set(ref) { batch.push(`set ${ref.path}`); },
        delete(ref) { batch.push(`delete ${ref.path}`); },
        async commit() { commits.push(batch.join(',')); },
      };
    },
    doc(_db, ...segments) { return { path: segments.join('/') }; },
  };
  store._readCollection = async (name) => (name === 'matches' ? { viejo: { date: '2026-01-01' }, a: { date: '2026-11-02' } } : {});
  const live = [];
  const file = buildBackup({
    matches: { a: { date: '2026-11-02', time: '21:00' }, b: { date: '2026-11-03', time: '21:00' } },
    users: { 'admin-uid': { role: 'admin', active: true }, 'por-mail': { role: 'admin', active: true } },
  }, new Date('2026-10-27T18:05:30Z'));
  await store.importDatabase(file, (progress) => live.push(`${progress.done}/${progress.total}`));
  assert.equal(live[0], '0/0');
  assert.equal(live.at(-1), '4/4');
  assert.deepEqual(live.filter((step) => step.endsWith('/4')), ['0/4', '1/4', '2/4', '3/4', '4/4']);
  assert.deepEqual(commits, ['delete matches/viejo', 'set matches/a', 'set matches/b', 'set users/por-mail']);
  assert.equal(commits.some((line) => line.includes('users/admin-uid')), false);
});

test('el alta de Firestore no está en la lista hasta el snapshot y el nombre completo la encuentra', async () => {
  const store = new FirebaseStore();
  store.db = {};
  const snaps = {};
  const written = [];
  store.fs = {
    collection(_db, name) { return { kind: 'col', name }; },
    doc(_db, ...segments) { return { path: segments.join('/') }; },
    query(ref, ...parts) { return { kind: 'query', ref, parts }; },
    where(field, op, value) { return { field, op, value }; },
    orderBy(field, dir) { return { orderBy: field, dir }; },
    limit(n) { return { limit: n }; },
    onSnapshot(ref, ...args) {
      const next = args.find((arg) => typeof arg === 'function');
      const name = ref?.name || ref?.ref?.name || '';
      if (name) snaps[name] = next;
      return () => {};
    },
    async addDoc(col, data) {
      written.push({ name: col.name, data });
      return { id: 'nuevo-id' };
    },
  };
  store.setActor({ uid: 'gustavo', name: 'Gustavo', role: 'admin' });
  // v312: Jugadores arranca diferido en Próximos; esta prueba lo pide como hace la pantalla de Jugadores.
  store.ensureData('roster');
  const seen = [];
  store.subscribe((view) => { seen.push(view.roster.map((person) => person.id)); });
  const viejo = { id: 'viejo', data: () => ({ name: 'Viejo', holders: ['gustavo'], createdBy: 'Gustavo', createdByUid: 'gustavo' }) };
  snaps.roster({ docs: [viejo] });
  const id = await store.addRoster({ name: 'López Visible Completo', phone: '', shortName: 'López' }, 'Gustavo');
  assert.equal(id, 'nuevo-id');
  assert.deepEqual(written[0].data.holders, ['gustavo']);
  assert.equal(store.state.roster.some((person) => person.id === 'nuevo-id'), false);
  assert.equal(seen.at(-1).includes('nuevo-id'), false);
  const pending = {
    id,
    until: Date.now() + 15000,
    person: { id, name: 'López Visible Completo', holders: ['gustavo'], createdByUid: 'gustavo', createdBy: 'Gustavo' },
  };
  const gap = withPendingRoster(store.state.roster, pending, Date.now());
  const actor = { uid: 'gustavo', name: 'Gustavo' };
  assert.equal(rosterForOrganizer(gap.roster, actor).some((person) => person.id === id), true);
  // v239: la búsqueda acepta varias palabras; el nombre completo ya encuentra la ficha.
  assert.equal(searchRoster(gap.roster, 'López Visible Completo').some((person) => person.id === id), true);
  assert.equal(searchRoster(gap.roster, '').some((person) => person.id === id), true);
  assert.equal(gap.pending, pending);
  snaps.roster({
    docs: [
      viejo,
      { id, data: () => ({ name: 'López Visible Completo', holders: ['gustavo'], createdBy: 'Gustavo', createdByUid: 'gustavo', shortName: 'López' }) },
    ],
  });
  assert.equal(seen.at(-1).includes(id), true);
  const landed = withPendingRoster(store.state.roster, pending, Date.now());
  assert.equal(landed.pending, null);
  assert.equal(landed.roster.filter((person) => person.id === id).length, 1);
  assert.equal(withPendingRoster([{ id: 'viejo' }], pending, pending.until).pending, null);
});

test('al conectar Firebase escucha las notas sin leer uid antes de crearlo', () => {
  const store = new FirebaseStore();
  store.setActor({ uid: 'gustavo', name: 'Gustavo', role: 'admin' });
  store.db = {};
  const queries = [];
  store.fs = {
    collection(_db, name) { return { kind: 'col', name }; },
    doc(_db, ...segments) { return { path: segments.join('/') }; },
    query(ref, ...parts) {
      const item = { ref, parts };
      queries.push(item);
      return item;
    },
    where(field, op, value) { return { field, op, value }; },
    orderBy(field, dir) { return { orderBy: field, dir }; },
    limit(n) { return { limit: n }; },
    onSnapshot() { return () => {}; },
  };
  assert.doesNotThrow(() => store._listen());
  const notes = queries.find((item) => item.ref?.name === 'rosterNotes');
  assert.ok(notes, 'falta la consulta de rosterNotes');
  assert.deepEqual(notes.parts[0], { field: 'ownerUid', op: '==', value: 'gustavo' });
  const readers = queries.find((item) => item.parts.some((part) => part.field === 'readers'));
  assert.equal(readers.parts.find((part) => part.field === 'readers').value, 'gustavo');
});

test('sin uid no se carga el backup y un organizador tampoco', async () => {
  const store = new FirebaseStore();
  const backup = buildBackup({ matches: { a: { date: '2026-11-02', time: '21:00' } } }, new Date('2026-10-27T18:05:30Z'));
  store.actor = { uid: 'martin', name: 'Martín', role: 'organizer' };
  await assert.rejects(() => store.importDatabase(backup), (error) => error.code === 'admin-only');
  store.actor = { uid: '', name: 'Gustavo', role: 'admin' };
  await assert.rejects(() => store.importDatabase(backup), (error) => error.code === 'admin-only' && /sesión/.test(error.message));
});

test('el backup se nombra con la hora de Buenos Aires y solo lo exporta el admin', async () => {
  const when = new Date('2026-10-27T18:05:30Z');
  assert.equal(backupFilename(when), 'Mis_partidos_2026-10-27_15-05.json');
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  store.key = 'f7c-test-backup';
  store.setActor({ uid: 'martin', name: 'Martín', role: 'organizer' });
  await assert.rejects(() => store.exportDatabase(), (error) => error.code === 'admin-only');
  store.setActor({ uid: 'gustavo', name: 'Gustavo', role: 'admin' });
  const id = await store.addMatch({ date: '2026-11-02', time: '21:00', note: 'Backup' }, 'Gustavo');
  const backup = await store.exportDatabase({ when });
  assert.equal(backup.format, 'mis-partidos-backup');
  assert.equal(backup.version, 1);
  assert.equal(backup.exportedAt, '2026-10-27T15:05:30-03:00');
  assert.equal(backup.collections.matches[id].note, 'Backup');
  assert.equal(backup.collections.users && typeof backup.collections.users, 'object');
  const parsed = parseBackup(JSON.stringify(backup));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.summary.counts.matches, 1);
  const built = buildBackup({ matches: { a: { date: '2026-11-02' } } }, when);
  assert.deepEqual(parseBackup(built).backup.collections.matches, built.collections.matches);
});

test('cargar un backup reemplaza los datos y un organizador no puede', async () => {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  store.key = 'f7c-test-restore';
  const when = new Date('2026-10-27T18:05:30Z');
  store.setActor({ uid: 'gustavo', name: 'Gustavo', role: 'admin' });
  const id = await store.addMatch({ date: '2026-11-02', time: '21:00', note: 'Original' }, 'Gustavo');
  const match = { id, date: '2026-11-02', capacity: 14 };
  const pid = await store.addPlayer(match, { name: 'Ana Backup', phone: '11 5555-0101' }, 'Gustavo');
  await store.setPrices({ matchPrice: 5000, promo2Price: 9000, promo3Price: 12000 });
  const backup = await store.exportDatabase({ when });
  await store.addMatch({ date: '2026-12-01', time: '10:00', note: 'Extra' }, 'Gustavo');
  store.setActor({ uid: 'martin', name: 'Martín', role: 'organizer' });
  await assert.rejects(() => store.importDatabase(backup), (error) => error.code === 'admin-only');
  store.setActor({ uid: 'gustavo', name: 'Gustavo', role: 'admin' });
  assert.equal(parseBackup('{').ok, false);
  assert.equal(parseBackup('{"format":"otro"}').ok, false);
  const summary = await store.importDatabase(JSON.stringify(backup));
  assert.equal(summary.counts.matches, 1);
  assert.equal(summary.counts.players, 1);
  const again = await store.exportDatabase({ when });
  assert.deepEqual(again.collections, backup.collections);
  const db = JSON.parse(mem.get(store.key));
  assert.equal(db.matches[id].note, 'Original');
  assert.equal(db.players[pid].name, 'Ana Backup');
  assert.equal(db.contacts.players[pid].phone, '5491155550101');
  assert.equal(Object.values(db.matches).some((match) => match.note === 'Extra'), false);
  assert.equal(db.settings.prices.matchPrice, 5000);
});

test('el backup incluye notas de todos, readers y un archivo viejo sigue cargando', async () => {
  assert.equal(COLLECTION_LABELS.rosterClaims, 'Acceso al WhatsApp');
  assert.equal(COLLECTION_LABELS.rosterNotes, 'Notas de jugadores');
  assert.equal(COLLECTION_LABELS.rosterRedirects, 'Fichas unidas');
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  store.key = 'f7c-test-backup-notes';
  const when = new Date('2026-10-27T18:05:30Z');
  store.setActor({ uid: 'gustavo', name: 'Gustavo', role: 'admin' });
  const id = await store.addRoster({ name: 'Con notas', phone: '5491166667777' }, 'Gustavo');
  await store.patchRoster(id, { notes: [{ id: 'g', matchId: 'm', matchDate: '2026-10-20', matchTime: '21:00', text: 'de Gustavo', createdAt: 1, updatedAt: 1 }] });
  const raw = JSON.parse(mem.get(store.key));
  raw.roster[id].holders = ['gustavo', 'martin'];
  raw.contacts.roster[id].readers = ['gustavo', 'martin'];
  raw.rosterNotes[`${id}_martin`] = {
    ownerUid: 'martin', rosterId: id,
    notes: [{ id: 'm1', matchId: 'm', matchDate: '2026-10-20', matchTime: '21:00', text: 'de Martín', createdAt: 2, updatedAt: 2, authorUid: 'martin' }],
  };
  raw.rosterClaims = { [`${id}_martin`]: { phone: '5491166667777', rosterId: id } };
  raw.rosterRedirects = { vieja: { intoId: id } };
  mem.set(store.key, JSON.stringify(raw));
  const backup = await store.exportDatabase({ when });
  assert.equal(backup.collections.rosterNotes[`${id}_gustavo`].notes[0].text, 'de Gustavo');
  assert.equal(backup.collections.rosterNotes[`${id}_martin`].notes[0].text, 'de Martín');
  assert.deepEqual(backup.collections.roster[id].holders, ['gustavo', 'martin']);
  assert.deepEqual(backup.collections.rosterContacts[id].readers, ['gustavo', 'martin']);
  assert.equal(backup.collections.rosterClaims[`${id}_martin`].rosterId, id);
  assert.equal(backup.collections.rosterRedirects.vieja.intoId, id);
  const seen = await new Promise((resolve) => {
    const off = store.subscribe((view) => { off(); resolve(view); });
  });
  assert.deepEqual(seen.rosterNotes[id].map((note) => note.text), ['de Gustavo']);
  await store.resetDatabase();
  assert.deepEqual(JSON.parse(mem.get(store.key)).rosterNotes, {});
  await store.importDatabase(backup);
  const restored = JSON.parse(mem.get(store.key));
  assert.equal(restored.rosterNotes[`${id}_martin`].notes[0].text, 'de Martín');
  assert.deepEqual(restored.roster[id].holders, ['gustavo', 'martin']);
  assert.deepEqual(restored.contacts.roster[id].readers, ['gustavo', 'martin']);
  assert.equal(restored.rosterRedirects.vieja.intoId, id);
  const old = buildBackup({ matches: { a: { date: '2026-11-02', time: '21:00' } } }, when);
  delete old.collections.rosterNotes;
  delete old.collections.rosterClaims;
  delete old.collections.rosterRedirects;
  const parsed = parseBackup(JSON.stringify(old));
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.backup.collections.rosterNotes, {});
  assert.equal(parsed.summary.counts.rosterNotes, 0);
  await store.importDatabase(parsed.backup);
  assert.deepEqual(JSON.parse(mem.get(store.key)).rosterNotes, {});
  assert.equal(JSON.parse(mem.get(store.key)).roster.a, undefined);
});

test('resetear la base la deja vacía y un organizador no puede', async () => {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  store.key = 'f7c-test-reset';
  store.setActor({ uid: 'gustavo', name: 'Gustavo', role: 'admin' });
  const id = await store.addMatch({ date: '2026-11-02', time: '21:00', note: 'Se borra' }, 'Gustavo');
  await store.addPlayer({ id, date: '2026-11-02', capacity: 14 }, { name: 'Ana Reset', phone: '11 5555-0199' }, 'Gustavo');
  await store.addRoster({ name: 'Plantel Reset', phone: '11 5555-0188' }, 'Gustavo');
  store.setActor({ uid: 'martin', name: 'Martín', role: 'organizer' });
  await assert.rejects(() => store.resetDatabase(), (error) => error.code === 'admin-only');
  store.setActor({ uid: 'gustavo', name: 'Gustavo', role: 'admin' });
  const before = JSON.parse(mem.get(store.key));
  before.behavior = { b1: { rosterId: 'x', type: 'manual', points: -1 } };
  before.payBatches = { p1: { ownerUid: 'gustavo' } };
  before.credits = { c1: { amount: 1000 } };
  before.log = { l1: { text: 'queda' } };
  before.compensations = { k1: { amount: 1 } };
  before.confirmations = { t1: { playerId: 'p' } };
  before.links = { Abcd1234: { m: 'm' } };
  before.rosterNotes = { n1: { notes: [] } };
  before.rosterClaims = { q1: { rosterId: 'x' } };
  before.rosterRedirects = { vieja: { intoId: 'x' } };
  before.rosterSuspensions = { s1: { rosterId: 'x' } };
  before.suspensionHistory = { h1: { rosterId: 'x' } };
  mem.set(store.key, JSON.stringify(before));
  const steps = [];
  await store.resetDatabase(({ done, total }) => steps.push([done, total]));
  assert.deepEqual(steps.at(-1), [1, 1]);
  const db = JSON.parse(mem.get(store.key));
  for (const name of ['matches', 'players', 'roster', 'venues', 'organizers', 'settings', 'confirmations', 'links', 'credits', 'log', 'compensations', 'rosterNotes', 'rosterClaims', 'rosterRedirects', 'rosterSuspensions', 'suspensionHistory', 'payBatches', 'behavior']) {
    assert.deepEqual(db[name], {}, name);
  }
  assert.deepEqual(db.contacts.players, {});
  assert.deepEqual(db.contacts.roster, {});
  const again = await store.exportDatabase();
  assert.equal(again.collections.matches && Object.keys(again.collections.matches).length, 0);
  assert.equal(Object.keys(again.collections.players).length, 0);
});

test('un pedido que no responde corta y no se toma como éxito', async () => {
  assert.equal(await withDeadline(Promise.resolve('ok'), 200, RESET_STALLED), 'ok');
  await assert.rejects(
    () => withDeadline(new Promise(() => {}), 30, RESET_STALLED),
    (error) => error.code === 'deadline-exceeded' && error.message === RESET_STALLED,
  );
});

test('si Firestore no responde, resetear avisa y no borra', async () => {
  const store = new FirebaseStore();
  store.actor = { uid: 'admin', name: 'Gustavo', role: 'admin' };
  store.resetTimeoutMs = 40;
  store.db = {};
  store.fs = {
    collection() { return {}; },
    getDocs() { return new Promise(() => {}); },
    doc() { return {}; },
    writeBatch() { throw new Error('no debía escribir'); },
  };
  await assert.rejects(() => store.resetDatabase(), (error) => {
    assert.equal(error.code, 'deadline-exceeded');
    assert.match(error.message, /Links \(links\)/);
    assert.match(error.message, /No se terminó de borrar/);
    return true;
  });
});

test('si el commit no responde, resetear nombra el documento', async () => {
  const store = new FirebaseStore();
  store.actor = { uid: 'admin', name: 'Gustavo', role: 'admin' };
  store.resetTimeoutMs = 40;
  store.db = {};
  let commits = 0;
  store.fs = {
    collection() { return {}; },
    getDocs() {
      return { forEach(fn) { fn({ id: 'm1', data: () => ({ note: 'x' }) }); } };
    },
    doc() { return {}; },
    writeBatch() {
      return {
        delete() {},
        set() {},
        commit() { commits += 1; return new Promise(() => {}); },
      };
    },
  };
  await assert.rejects(() => store.resetDatabase(), (error) => {
    assert.equal(error.code, 'deadline-exceeded');
    assert.match(error.message, /No se pudo borrar links\/m1/);
    assert.match(error.message, /No se terminó de borrar/);
    return true;
  });
  assert.equal(commits, 1);
});

test('Drive: ID de config, nombre para compartir y cuerpo multipart', () => {
  assert.equal(driveClientId({}), '');
  assert.equal(driveClientId({ GOOGLE_DRIVE_CLIENT_ID: 'TU_ID' }), '');
  assert.equal(driveClientId({ GOOGLE_DRIVE_CLIENT_ID: ' 123-abc.apps.googleusercontent.com ' }), '123-abc.apps.googleusercontent.com');
  // Chrome no comparte .json: va como .txt con el mismo contenido.
  assert.equal(shareableBackupName('Mis_partidos_2026-10-30_09-00.json'), 'Mis_partidos_2026-10-30_09-00.txt');
  const body = multipartBody({ name: 'a.json', parents: ['f'] }, '{"x":1}', 'B');
  assert.equal(body, '--B\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n{"name":"a.json","parents":["f"]}\r\n--B\r\nContent-Type: application/json\r\n\r\n{"x":1}\r\n--B--\r\n');
});

test('Drive: permiso drive.file y subida a la carpeta de backups', async () => {
  forgetDriveToken();
  const asked = [];
  globalThis.google = { accounts: { oauth2: { initTokenClient(cfg) {
    return { requestAccessToken() { asked.push(cfg); cfg.callback({ access_token: 'tok', expires_in: 3600 }); } };
  } } } };
  try {
    assert.equal(await requestDriveToken('id.apps.googleusercontent.com', { now: () => 0 }), 'tok');
    assert.equal(await requestDriveToken('id.apps.googleusercontent.com', { now: () => 1000 }), 'tok');
    assert.equal(asked.length, 1, 'el permiso vigente no se vuelve a pedir');
    assert.equal(asked[0].scope, DRIVE_SCOPE);
    assert.equal(DRIVE_SCOPE, 'https://www.googleapis.com/auth/drive.file');

    forgetDriveToken();
    globalThis.google.accounts.oauth2.initTokenClient = (cfg) => ({ requestAccessToken() { cfg.error_callback({ type: 'popup_closed' }); } });
    await assert.rejects(requestDriveToken('id.apps.googleusercontent.com'), (e) => e.code === 'drive/cancelled');
  } finally {
    delete globalThis.google;
    forgetDriveToken();
  }

  const calls = [];
  const reply = (status, json) => ({ ok: status < 300, status, json: async () => json });
  const fakeFetch = (existing) => async (url, init = {}) => {
    calls.push({ url, method: init.method || 'GET', headers: init.headers || {}, body: init.body || '' });
    if (!init.method) return reply(200, { files: existing ? [{ id: 'old-folder' }] : [] });
    if (/upload/.test(url)) return reply(200, { id: 'file-9' });
    return reply(200, { id: 'new-folder' });
  };
  assert.equal(await ensureBackupFolder('tok', fakeFetch(true)), 'old-folder');
  assert.equal(calls.length, 1);
  assert.match(decodeURIComponent(calls[0].url), new RegExp(`name='${DRIVE_FOLDER}'`));
  calls.length = 0;
  const saved = await uploadBackupToDrive({ token: 'tok', filename: 'b.json', text: '{"format":"mis-partidos-backup"}', fetchImpl: fakeFetch(false), boundary: 'Z' });
  assert.equal(saved.id, 'file-9');
  assert.deepEqual(calls.map((c) => c.method), ['GET', 'POST', 'POST']);
  assert.equal(JSON.parse(calls[1].body).mimeType, 'application/vnd.google-apps.folder');
  assert.equal(calls[2].headers['Content-Type'], 'multipart/related; boundary=Z');
  assert.equal(calls[2].headers.Authorization, 'Bearer tok');
  assert.ok(calls[2].body.includes('"parents":["new-folder"]') && calls[2].body.includes('{"format":"mis-partidos-backup"}'));

  const denied = async () => ({ ok: false, status: 403, json: async () => ({ error: { message: 'Drive API has not been used in project' } }) });
  await assert.rejects(ensureBackupFolder('tok', denied), (e) => e.code === 'drive/403' && /Drive API/.test(e.message));
});

test('lo que sobra del partido queda en quien lo cobró y primero se cubre al de Se anotó con', () => {
  const parts = [
    { kind: 'cash', amount: 9000, name: 'Gustavo', uid: 'gus', confirmed: true },
    { kind: 'transfer', amount: 9000, name: 'Gustavo', uid: 'gus', confirmed: true },
  ];
  const [row] = planRows({
    rows: [{ due: 9000, signupName: 'Gustavo', parts }],
    debts: [{ id: 'old', owed: 2000, label: 'Jueves 01/10 · 20:00 hs', organizerName: 'Gustavo' }],
  });
  assert.equal(row.applied.used.reduce((sum, item) => sum + item.amount, 0), 9000);
  assert.equal(row.applied.settlements[0].amount, 2000);
  assert.equal(row.applied.credits[0].amount, 7000);
  assert.equal(row.applied.credits[0].name, 'Gustavo');
  const other = planRows({
    rows: [{
      due: 5000,
      signupName: 'Gustavo',
      parts: [{ kind: 'transfer', amount: 8000, name: 'Martín', uid: 'mar', confirmed: false }],
    }],
    debts: [],
  })[0];
  assert.equal(other.applied.used.length, 0);
  assert.equal(other.pending[0].amount, 8000);
  assert.equal(other.projected.used[0].name, 'Martín');
  assert.equal(other.projected.credits[0].amount, 3000);
});

test('la compensación reparte el día y NO cuenta lo pendiente de confirmar (v294; antes sí, v81)', () => {
  const staff = [{ uid: 'gus', name: 'Gustavo', active: true }, { uid: 'mar', name: 'Martín', active: true }];
  const match = { id: 'm', date: '2026-10-18', adders: ['*'], splitMode: 'signed', price: 5000 };
  const players = [
    { id: 'a', matchId: 'm', name: 'A', waiting: false, signedUpWith: 'gus', signedUpWithName: 'Gustavo', paid: true, split: true, cash: 30000, cashTo: 'Martín', transfer: 0, fromCredit: 0 },
    { id: 'b', matchId: 'm', name: 'B', waiting: false, signedUpWith: 'mar', signedUpWithName: 'Martín', paid: true, split: true, cash: 0, transfer: 0, fromCredit: 0, pendingTransfer: 20000, pendingTo: 'Gustavo' },
  ];
  const day = dayCompensation([match], players, staff);
  assert.equal(day.missing.length, 0);
  const gus = day.rows.find((row) => row.uid === 'gus');
  const mar = day.rows.find((row) => row.uid === 'mar');
  assert.equal(gus.entitled, 30000);
  assert.equal(mar.entitled, 20000);
  assert.equal(mar.collected, 30000);
  assert.equal(gus.collected, 20000);
  assert.equal(day.transfers[0].fromName, 'Martín');
  assert.equal(day.transfers[0].toName, 'Gustavo');
  assert.equal(day.transfers[0].amount, 10000);
  const equal = { ...match, splitMode: 'equal' };
  const split = dayCompensation([equal], players, staff);
  assert.equal(split.rows.find((row) => row.uid === 'gus').entitled, 25000);
  assert.equal(split.rows.find((row) => row.uid === 'mar').entitled, 25000);
  const open = dayCompensation([{ ...equal, adders: ['gus'] }], [{ id: 'c', matchId: 'm', name: 'C', waiting: false }], staff);
  assert.equal(open.missing.length, 1);
  assert.equal(open.transfers.length, 0);
  const kept = reconcileTransfers([{ fromUid: 'mar', toUid: 'gus', amount: 10000, doneAt: 5, stale: false }], [{ fromUid: 'mar', toUid: 'gus', fromName: 'Martín', toName: 'Gustavo', amount: 4000, doneAt: null, stale: false }]);
  assert.equal(kept[0].doneAt, 5);
  assert.equal(kept[0].stale, true);
  assert.equal(kept[0].removed, false);
  assert.equal(day.transfers[0].removed, false);
  const gone = reconcileTransfers([{ fromUid: 'mar', toUid: 'gus', amount: 5000, doneAt: 5, stale: false, removed: false }], []);
  assert.equal(gone[0].removed, true);
  assert.equal(gone[0].doneAt, 5);
  const waitingPay = dayCompensation([match], [{
    id: 'w', matchId: 'm', name: 'W', waiting: false, signedUpWithName: 'Gustavo',
    awaiting: [{ id: '1', kind: 'transfer', amount: 8000, to: 'Martín', toUid: 'mar' }],
  }], staff);
  // v294: quien tiene solo un pendiente de confirmar «falta cargar el pago» y frena el cálculo.
  assert.equal(waitingPay.missing.length, 1);
  assert.deepEqual(waitingPay.missing[0].awaitingBy, ['Martín']);
  assert.equal(waitingPay.transfers.length, 0);
  assert.equal(waitingPay.rows.length, 0, 'el pendiente no suma como cobrado ni como a favor');
  assert.equal(waitingPay.awaiting.length, 1);
  assert.equal(waitingPay.awaiting[0].name, 'Martín');
  assert.equal(waitingPay.awaiting[0].total, 8000);
  const freeDay = dayCompensation([match], [{ id: 'f', matchId: 'm', name: 'F', waiting: false, freePlay: true, signedUpWithName: 'Gustavo' }], staff);
  assert.equal(freeDay.missing.length, 0);
  assert.equal(freeDay.rows.length, 0);
  const three = [{ ...staff[0] }, staff[1], { uid: 'zoe', name: 'Zoe', active: true }, { uid: 'old', name: 'Viejo', active: false }];
  const cents = dayCompensation([{ ...equal, adders: ['*'] }], [{ id: 'z', matchId: 'm', name: 'Z', waiting: false, paid: true, split: true, cash: 10000, cashTo: 'Gustavo' }], three);
  assert.equal(cents.rows.find((row) => row.uid === 'old'), undefined);
  const centsOf = (uid) => Math.round(cents.rows.find((row) => row.uid === uid).entitled * 100);
  assert.equal(centsOf('gus'), 333334);
  assert.equal(centsOf('mar'), 333333);
  assert.equal(centsOf('zoe'), 333333);
  const summed = dayCompensation([
    { id: 'a', date: '2026-10-16', adders: ['*'], splitMode: 'equal' },
    { id: 'b', date: '2026-10-16', adders: ['*'], splitMode: 'signed', cancelled: false },
  ], [
    { id: 'p1', matchId: 'a', waiting: false, signedUpWithName: 'Gustavo', paid: true, split: true, cash: 10000, cashTo: 'Gustavo' },
    { id: 'p2', matchId: 'b', waiting: false, signedUpWithName: 'Martín', paid: true, split: true, cash: 4000, cashTo: 'Gustavo' },
  ], staff);
  assert.equal(summed.rows.find((row) => row.uid === 'gus').collected, 14000);
  assert.equal(summed.rows.find((row) => row.uid === 'gus').entitled, 5000);
  assert.equal(summed.rows.find((row) => row.uid === 'mar').entitled, 9000);
  assert.equal(summed.transfers[0].fromName, 'Gustavo');
  assert.equal(summed.transfers[0].toName, 'Martín');
  assert.equal(summed.transfers[0].amount, 9000);
  const skipped = dayCompensation([{ ...match, cancelled: true }], players, staff);
  assert.equal(skipped.rows.length, 0);
});

test('el mes suma lo que le corresponde cada día al organizador', () => {
  const staff = [{ uid: 'gus', name: 'Gustavo', active: true }, { uid: 'mar', name: 'Martín', active: true }];
  const matches = [
    { id: 'a', date: '2026-11-03', adders: ['*'], splitMode: 'equal' },
    { id: 'b', date: '2026-11-10', adders: ['gus'], splitMode: 'equal' },
    { id: 'x', date: '2026-11-10', adders: ['*'], splitMode: 'equal', cancelled: true },
    { id: 'c', date: '2026-12-01', adders: ['*'], splitMode: 'equal' },
  ];
  const players = [
    { id: 'p1', matchId: 'a', waiting: false, paid: true, split: true, cash: 10000, cashTo: 'Gustavo' },
    { id: 'p2', matchId: 'b', waiting: false, paid: true, split: true, cash: 8000, cashTo: 'Gustavo' },
    { id: 'p4', matchId: 'x', waiting: false, paid: true, split: true, cash: 90000, cashTo: 'Gustavo' },
    { id: 'p3', matchId: 'c', waiting: false, paid: true, split: true, cash: 4000, cashTo: 'Martín' },
  ];
  const daily = (date, uid) => {
    const day = dayCompensation(matches.filter((item) => item.date === date), players, staff);
    return day.rows.find((row) => row.uid === uid)?.entitled || 0;
  };
  const played = new Date('2027-01-15T12:00:00-03:00');
  const shares = organizerShareByPeriod({ matches, players, staff, uid: 'gus', grain: 'month', now: played });
  const dayOf = (date) => organizerDayShare({
    matches: matches.filter((item) => item.date === date),
    players,
    staff,
    uid: 'gus',
    now: played,
  });
  assert.equal(daily('2026-11-03', 'gus'), 5000);
  assert.equal(daily('2026-11-10', 'gus'), 8000);
  assert.equal(dayOf('2026-11-03'), daily('2026-11-03', 'gus'));
  assert.equal(dayOf('2026-11-10'), daily('2026-11-10', 'gus'));
  assert.equal(shares.get('2026-11'), dayOf('2026-11-03') + dayOf('2026-11-10'));
  assert.equal(shares.get('2026-12'), dayOf('2026-12-01'));
  const years = organizerShareByPeriod({ matches, players, staff, uid: 'gus', grain: 'year', now: played });
  const yearFromDays = dayOf('2026-11-03') + dayOf('2026-11-10') + dayOf('2026-12-01');
  const yearFromMonths = shares.get('2026-11') + shares.get('2026-12');
  assert.equal(years.get('2026'), yearFromDays);
  assert.equal(years.get('2026'), yearFromMonths);
  const martin = organizerShareByPeriod({ matches, players, staff, uid: 'mar', grain: 'month', now: played });
  assert.equal(martin.get('2026-11'), daily('2026-11-03', 'mar') + daily('2026-11-10', 'mar'));
  assert.equal(daily('2026-11-10', 'mar'), 0);
  const sameDay = [
    { id: 'd1', date: '2026-11-03', adders: ['*'], splitMode: 'equal' },
    { id: 'd2', date: '2026-11-03', adders: ['*'], splitMode: 'equal' },
  ];
  const people = [
    { id: 'q1', matchId: 'd1', waiting: false, paid: true, split: true, cash: 10000, cashTo: 'Gustavo' },
    { id: 'q2', matchId: 'd2', waiting: false, paid: true, split: true, cash: 6000, cashTo: 'Gustavo' },
  ];
  const together = dayCompensation(sameDay, people, staff).rows.find((row) => row.uid === 'gus').entitled;
  assert.equal(organizerDayShare({ matches: sameDay, players: people, staff, uid: 'gus', now: played }), together);
  assert.equal(organizerShareByPeriod({ matches: sameDay, players: people, staff, uid: 'gus', now: played }).get('2026-11'), together);
});

test('te correspondió: solo el total, partes iguales o lo que anotó', () => {
  const staff = [{ uid: 'gus', name: 'Gustavo', active: true }, { uid: 'mar', name: 'Martín', active: true }];
  const paid = (id, matchId, cash, cashTo, signed) => ({
    id, matchId, waiting: false, paid: true, split: true, cash, cashTo, transfer: 0, fromCredit: 0,
    ...(signed ? { signedUpWith: signed.uid, signedUpWithName: signed.name } : {}),
  });
  const played = new Date('2026-11-16T12:00:00-03:00');
  const share = (matches, players) => organizerDayShare({
    matches, players, staff, uid: 'gus', name: 'Gustavo', now: played,
  });
  const collectedSum = (matches, players) => dayCompensation(matches, players, staff).rows
    .reduce((sum, row) => sum + row.collected, 0);

  const soloMatch = [{ id: 'solo', date: '2026-11-01', adders: ['gus'], splitMode: 'equal' }];
  const soloPlayers = [
    paid('s1', 'solo', 5000, 'Gustavo'),
    paid('s2', 'solo', 3000, 'Martín'),
  ];
  const solo = share(soloMatch, soloPlayers);
  const soloSheet = dayCompensation(soloMatch, soloPlayers, staff).rows.find((row) => row.uid === 'gus');
  assert.equal(solo, 8000);
  assert.equal(solo, collectedSum(soloMatch, soloPlayers));
  assert.equal(soloSheet.collected, 5000);
  assert.notEqual(solo, soloSheet.collected);

  const equalMatch = [{ id: 'eq', date: '2026-11-02', adders: ['*'], splitMode: 'equal' }];
  const equalPlayers = [
    paid('e1', 'eq', 10000, 'Gustavo'),
    paid('e2', 'eq', 6000, 'Martín'),
  ];
  const equalDay = dayCompensation(equalMatch, equalPlayers, staff);
  const equal = share(equalMatch, equalPlayers);
  assert.equal(equalDay.rows.find((row) => row.uid === 'gus').entitled, 8000);
  assert.equal(equal, 8000);
  assert.equal(collectedSum(equalMatch, equalPlayers), 16000);
  assert.notEqual(equal, 16000);
  assert.notEqual(equal, equalDay.rows.find((row) => row.uid === 'gus').collected);

  const signedMatch = [{ id: 'sig', date: '2026-11-03', adders: ['*'], splitMode: 'signed' }];
  const signedPlayers = [
    paid('g1', 'sig', 4000, 'Martín', { uid: 'gus', name: 'Gustavo' }),
    paid('m1', 'sig', 7000, 'Gustavo', { uid: 'mar', name: 'Martín' }),
    paid('m2', 'sig', 5000, 'Martín', { uid: 'mar', name: 'Martín' }),
  ];
  const signedDay = dayCompensation(signedMatch, signedPlayers, staff);
  const signed = share(signedMatch, signedPlayers);
  assert.equal(signedDay.rows.find((row) => row.uid === 'gus').entitled, 4000);
  assert.equal(signed, 4000);
  assert.equal(collectedSum(signedMatch, signedPlayers), 16000);
  assert.notEqual(signed, 16000);
  assert.notEqual(signed, signedDay.rows.find((row) => row.uid === 'gus').collected);

  const month = organizerShareByPeriod({
    matches: [...soloMatch, ...equalMatch, ...signedMatch],
    players: [...soloPlayers, ...equalPlayers, ...signedPlayers],
    staff,
    uid: 'gus',
    name: 'Gustavo',
    now: played,
  });
  assert.equal(month.get('2026-11'), solo + equal + signed);
});

test('Jugador cuenta todos los partidos que organizó, los haya pagado o no', () => {
  const staff = [
    { uid: 'gus', name: 'Gustavo', role: 'admin', active: true },
    { uid: 'mar', name: 'Martín', role: 'organizer', active: true },
  ];
  const person = { id: 'luna', name: 'Luna' };
  const gus = { uid: 'gus', name: 'Gustavo' };
  const row = (id, matchId, extra) => ({
    id, matchId, rosterId: 'luna', name: 'Luna', waiting: false,
    paid: true, split: true, cash: 0, transfer: 0, fromCredit: 0, ...extra,
  });
  assert.equal(signupOrganizerUid({ signedUpWith: 'mar', addedByUid: 'gus' }), 'mar');
  assert.equal(signupOrganizerUid({ addedByUid: 'gus' }), 'gus');
  const matches = [
    { id: 'solo', date: '2026-10-09', adders: ['gus'], splitMode: 'equal', price: 5000 },
    { id: 'eq', date: '2026-10-08', adders: ['*'], splitMode: 'equal', price: 8000 },
    { id: 'sig', date: '2026-11-03', adders: ['*'], splitMode: 'signed', price: 6000 },
    { id: 'wait', date: '2026-11-03', adders: ['*'], splitMode: 'signed', price: 1000 },
    { id: 'off', date: '2026-12-01', adders: ['gus'], splitMode: 'equal', price: 7000, cancelled: true },
    { id: 'hidden', date: '2026-12-02', adders: ['gus'], splitMode: 'equal', price: 3000 },
    { id: 'noprice', date: '2026-11-04', adders: ['*'], splitMode: 'equal' },
  ];
  const players = [
    row('a', 'solo', { cash: 5000, cashTo: 'Gustavo', addedByUid: 'gus' }),
    row('b', 'eq', { cash: 8000, cashTo: 'Gustavo', signedUpWith: 'gus', signedUpWithName: 'Gustavo' }),
    row('c', 'eq', { cash: 9000, cashTo: 'Martín', signedUpWith: 'mar', signedUpWithName: 'Martín', addedByUid: 'gus' }),
    row('d', 'sig', { cash: 6000, cashTo: 'Martín', signedUpWith: 'gus', signedUpWithName: 'Gustavo' }),
    row('e', 'wait', { cash: 1000, waiting: true, signedUpWith: 'gus', signedUpWithName: 'Gustavo' }),
    row('f', 'off', { cash: 7000, signedUpWith: 'gus', signedUpWithName: 'Gustavo' }),
    row('g', 'hidden', { cash: 3000, signedUpWith: 'gus', signedUpWithName: 'Gustavo' }),
    row('i', 'noprice', { cash: 8000, cashTo: 'Gustavo', signedUpWith: 'gus', signedUpWithName: 'Gustavo' }),
  ];
  const visible = matches.filter((match) => match.id !== 'hidden');
  const now = new Date('2026-12-15T12:00:00-03:00');
  const months = playerOrganizerMonths({ person, players, matches: visible, staff, who: gus, now });
  assert.deepEqual(months.map((item) => item.key), ['2026-11', '2026-10']);
  const nov = months.find((item) => item.key === '2026-11');
  const oct = months.find((item) => item.key === '2026-10');
  assert.equal(nov.matches, 2);
  assert.equal(nov.paid, 6000 + 8000);
  // eq se cuenta una vez aunque también haya una fila anotada con el otro organizador.
  assert.equal(oct.matches, 2);
  assert.equal(oct.paid, 5000 + 8000);
  assert.equal(oct.label, 'Oct 2026');
  const skipped = playerOrganizerMonths({
    person,
    players: [
      row('z', 'due', { cash: 0, signedUpWith: 'gus', signedUpWithName: 'Gustavo' }),
      row('pend', 'pend', { cash: 0, pendingTransfer: 5000, pendingTo: 'Gustavo', signedUpWith: 'gus', signedUpWithName: 'Gustavo' }),
      row('aus', 'aus', { cash: 5000, cashTo: 'Martín', confirmed: 'no', signedUpWith: 'gus', signedUpWithName: 'Gustavo' }),
      row('np', 'np', { cash: 5000, noPlay: true, signedUpWith: 'gus', signedUpWithName: 'Gustavo' }),
      row('fut', 'fut', { cash: 5000, cashTo: 'Martín', signedUpWith: 'gus', signedUpWithName: 'Gustavo' }),
    ],
    matches: [
      { id: 'due', date: '2026-11-08', price: 5000 },
      { id: 'pend', date: '2026-11-09', price: 5000 },
      { id: 'aus', date: '2026-11-10', price: 5000 },
      { id: 'np', date: '2026-11-11', price: 5000 },
      { id: 'fut', date: '2026-12-20', price: 5000 },
    ],
    staff,
    who: gus,
    now,
  });
  assert.equal(skipped.length, 1);
  assert.equal(skipped[0].key, '2026-11');
  assert.equal(skipped[0].matches, 2);
  assert.equal(skipped[0].paid, 5000 + 5000);
  const seven = playerOrganizerMonths({
    person,
    players: [1, 2, 3, 4, 5, 6, 7].map((n) => row(`n${n}`, `m${n}`, {
      cash: 5000, cashTo: n % 2 ? 'Martín' : 'Gustavo', signedUpWith: 'gus', signedUpWithName: 'Gustavo',
    })),
    matches: [1, 2, 3, 4, 5, 6, 7].map((n) => ({
      id: `m${n}`, date: `2026-11-${String(n).padStart(2, '0')}`, price: 5000,
    })),
    staff,
    who: gus,
    now,
  });
  assert.equal(seven[0].matches, 7);
  assert.equal(seven[0].paid, 35000);
});

test('Día lista los partidos ya jugados del mes aunque no haya cálculo', () => {
  const today = '2026-10-19';
  const staff = [
    { uid: 'gus', name: 'Gustavo', active: true },
    { uid: 'mar', name: 'Martín', active: true },
  ];
  const matches = [
    { id: 'a', date: '2026-10-05', adders: ['gus'], createdByUid: 'gus' },
    { id: 'gus-name', date: '2026-10-18', adders: ['nadie'], createdBy: 'Gus' },
    { id: 'hoy', date: '2026-10-19', adders: ['gus'], createdByUid: 'gus' },
    { id: 'futuro', date: '2026-10-20', adders: ['gus'], createdByUid: 'gus' },
    { id: 'viejo', date: '2026-09-28', adders: ['gus'], createdByUid: 'gus' },
    { id: 'cancelado', date: '2026-10-12', adders: ['gus'], createdByUid: 'gus', cancelled: true },
    { id: 'ajeno', date: '2026-10-08', adders: ['mar'], createdByUid: 'mar' },
  ];
  assert.deepEqual(
    diaDatesForOrganizer({ today, matches, staff, who: { uid: 'gus', name: 'Gustavo' } }),
    ['2026-10-18', '2026-10-05'],
  );
  assert.deepEqual(diaDatesForOrganizer({ today, matches, staff, who: { uid: 'mar', name: 'Martín' } }), ['2026-10-08']);
  const done = compensationDoneDates([{ date: '2026-10-02' }]);
  assert.equal(done.has('2026-10-02'), true);
  assert.equal(diaDatesForOrganizer({ today, matches, staff, who: { uid: 'gus', name: 'Gustavo' } }).includes('2026-10-02'), false);
});

test('Día no muestra un día que no organizó quien está logueado', () => {
  const staff = [
    { uid: 'gus', name: 'Gustavo', active: true },
    { uid: 'mar', name: 'Martín', active: true },
  ];
  const today = '2026-11-10';
  const done = [
    { date: '2026-11-01' },
    { date: '2026-11-02' },
    { date: '2026-11-03' },
    { date: '2026-11-04' },
    { date: '2026-10-31' },
  ];
  const matches = [
    { id: 'gus-only', date: '2026-11-01', adders: ['gus'], createdByUid: 'gus' },
    { id: 'mar-only', date: '2026-11-03', adders: ['mar'], createdByUid: 'mar' },
    { id: 'open', date: '2026-11-04', adders: ['*'], createdByUid: 'gus' },
  ];
  const forWho = (uid, name) => diaDatesForOrganizer({
    today, matches, staff, who: { uid, name },
  });
  assert.deepEqual(forWho('gus', 'Gustavo'), ['2026-11-04', '2026-11-01']);
  assert.deepEqual(forWho('mar', 'Martín'), ['2026-11-04', '2026-11-03']);
  const played = new Date('2026-11-16T12:00:00-03:00');
  const month = organizerShareByPeriod({ matches, players: [], staff, uid: 'mar', name: 'Martín', grain: 'month', now: played });
  const dayOf = (date) => organizerDayShare({
    matches: matches.filter((item) => item.date === date),
    players: [],
    staff,
    uid: 'mar',
    name: 'Martín',
    now: played,
  });
  assert.equal(dayOf('2026-11-01'), 0);
  assert.equal(month.get('2026-11'), dayOf('2026-11-01') + dayOf('2026-11-03') + dayOf('2026-11-04'));
});

test('la ficha del partido cuenta solo lo que cobró quien está logueado', () => {
  const who = { uid: 'mar', name: 'Martín' };
  const players = [
    { id: 'j', matchId: 'm', name: 'Juan', signedUpWith: 'mar', addedBy: 'Gustavo', paid: true, split: true, cash: 4500, cashTo: 'Martín', transfer: 0 },
    { id: 'n', matchId: 'm', name: 'Nico', signedUpWith: 'mar', addedBy: 'Martín' },
    { id: 'p', matchId: 'm', name: 'Pedro', signedUpWith: 'gus', addedBy: 'Gustavo', paid: true, split: true, transfer: 5000, transferTo: 'Gustavo' },
    { id: 'a', matchId: 'm', name: 'Ana', signedUpWith: 'gus', paid: true, split: true, cash: 2000, cashTo: 'Gustavo', transfer: 3000, transferTo: 'Gustavo', pendingTransfer: 1500, pendingTo: 'Gustavo' },
  ];
  const mine = organizerReceipts(players, who);
  assert.equal(mine.added, 2);
  assert.equal(mineAddedLabel([
    ...players,
    { id: 'w', name: 'Espera', signedUpWith: 'mar', waiting: true },
    { id: 'x', name: 'Nojugo', signedUpWith: 'mar', noPlay: true },
  ], who, matchCapacity({ perTeam: 7 })), 'Anotados por mí: 2/14');
  assert.equal(mine.cash, 4500);
  assert.equal(mine.cashPlayers, 1);
  assert.equal(mine.transfer, 0);
  const gus = organizerReceipts(players, { uid: 'gus', name: 'Gustavo' });
  assert.equal(gus.added, 2);
  assert.equal(gus.cash, 2000);
  assert.equal(gus.cashPlayers, 1);
  assert.equal(gus.transfer, 8000);
  assert.equal(gus.transferPlayers, 2);
});

test('Gus cuenta como Gustavo en el resumen, las estadísticas y el cobro', () => {
  assert.equal(sameOrganizerIdentity('Gus', { uid: 'gustavo', name: 'Gustavo' }), true);
  assert.equal(sameOrganizerIdentity({ uid: 'gustavo', name: 'Otro' }, { uid: 'gustavo', name: 'Gustavo' }), true);
  assert.equal(sameOrganizerIdentity('Martín', 'Gustavo'), false);
  assert.equal(sameOrganizerIdentity('Gu', 'Gustavo'), false);
  assert.equal(canonicalOrganizerName('Gus', [{ uid: 'gustavo', name: 'Gustavo' }, { uid: 'martin', name: 'Martín' }]), 'Gustavo');
  assert.equal(canonicalOrganizerName('gustavo', [{ name: 'Gustavo' }]), 'Gustavo');
  assert.equal(canonicalOrganizerName('Martín', 'Gustavo'), 'Martín');
  assert.equal(canonicalOrganizerName('Gus', [{ name: 'Gustavo' }, { name: 'Gustavo López' }]), 'Gus');
  const players = [
    { id: 'a', matchId: 'm', name: 'Ana', signedUpWith: 'gustavo', paid: true, split: true, cash: 5000, cashTo: 'Gus' },
    { id: 'b', matchId: 'm', name: 'Beto', addedBy: 'Gus', paid: true, split: true, transfer: 5000, transferTo: 'Gus', pendingTransfer: 1000, pendingTo: 'Gus' },
    { id: 'c', matchId: 'm', name: 'Ciro', addedBy: 'Martín', paid: true, split: true, transfer: 9000, transferTo: 'Martín' },
  ];
  const who = { uid: 'gustavo', name: 'Gustavo' };
  const mine = organizerReceipts(players, who);
  assert.equal(mine.added, 2);
  assert.equal(mine.cash, 5000);
  assert.equal(mine.cashPlayers, 1);
  assert.equal(mine.transfer, 5000);
  assert.equal(mine.transferPlayers, 1);
  const take = organizerViewTake({
    match: { id: 'm', price: 5000 },
    players,
    matches: [{ id: 'm', price: 5000 }],
    who,
  });
  assert.equal(take.collected, 10000);
  assert.equal(take.pending, 1000);
  assert.equal(mineSummary(players, 'Gustavo').amount, 10000);
  assert.equal(mineSummary(players, 'Gustavo').pending, 1000);
  assert.equal(mineSummary(players, 'Martín').amount, 9000);
  const received = receivePendingTransfer({
    paid: false,
    split: true,
    cash: 2000,
    cashTo: 'Gus',
    transfer: 0,
    pendingTransfer: 3000,
    pendingTo: 'Gus',
    paidUpdatedBy: 'Gus',
  }, 'Gustavo', 30);
  assert.equal(received.ok, true);
  assert.equal(received.patch.cashTo, 'Gustavo');
  assert.equal(received.patch.transferTo, 'Gustavo');
  assert.equal(received.patch.transfer, 3000);
  assert.equal(received.patch.pendingTransfer, null);
  assert.equal(received.patch.receivedBy, 'Gustavo');
  assert.equal(received.patch.paidUpdatedBy, 'Gustavo');
  assert.equal(paymentStatusText(received.patch), 'Pagó $5.000 · Efectivo $2.000 · Transferencia $3.000 · cobró Gustavo');
});

test('Estadísticas no suma la plata de otro organizador', () => {
  const staff = [
    { uid: 'gus', name: 'Gustavo', active: true },
    { uid: 'mar', name: 'Martín', active: true },
  ];
  const matches = [
    { id: 'mio', date: '2026-10-15', adders: ['gus'], createdByUid: 'gus', price: 5000 },
    { id: 'ajeno', date: '2026-10-16', adders: ['mar'], createdByUid: 'mar', price: 5000 },
  ];
  const players = [
    { id: 'a', matchId: 'mio', name: 'Ana', signedUpWith: 'gus', paid: true, split: true, cash: 5000, cashTo: 'Gustavo' },
    { id: 'b', matchId: 'mio', name: 'Beto', signedUpWith: 'mar', paid: true, split: true, transfer: 3000, transferTo: 'Martín' },
    { id: 'c', matchId: 'ajeno', name: 'Ciro', signedUpWith: 'mar', paid: true, split: true, cash: 9000, cashTo: 'Martín' },
  ];
  const gus = { uid: 'gus', name: 'Gustavo' };
  const take = organizerViewTake({ match: matches[0], players, matches, who: gus });
  assert.equal(take.collected, 5000);
  assert.equal(take.byOrganizer.length, 0);
  assert.equal(take.byMethod.some((row) => row.kind === 'transfer'), false);
  const months = periodBuckets({ matches, players, grain: 'month', who: gus, staff });
  const oct = months.find((row) => row.key === '2026-10');
  assert.equal(oct.matches, 1);
  assert.equal(oct.collected, 5000);
  assert.equal(matchOrganizedBy(matches[1], staff, gus), false);
});

test('Mes cuenta lugares anotados por él y la promo una sola vez', () => {
  const staff = [
    { uid: 'gus', name: 'Gustavo', active: true },
    { uid: 'mar', name: 'Martín', active: true },
  ];
  const gus = { uid: 'gus', name: 'Gustavo' };
  const prices = { matchPrice: 5000, promo2Price: 9000, promo3Price: 12000 };
  const phone = '5491190000181';
  const matches = [
    { id: 'm1', date: '2026-10-10', time: '18:00', price: 5000, adders: ['gus'], createdByUid: 'gus' },
    { id: 'm2', date: '2026-10-10', time: '21:00', price: 5000, adders: ['gus'], createdByUid: 'gus' },
    { id: 'ajeno', date: '2026-10-11', time: '19:00', price: 5000, adders: ['mar'], createdByUid: 'mar' },
  ];
  const players = [
    { id: 'p1', matchId: 'm1', name: 'Luciano', phone, signedUpWith: 'gus', paid: true, split: true, cash: 9000, cashTo: 'Martín' },
    { id: 'p2', matchId: 'm2', name: 'Luciano', phone, signedUpWith: 'gus' },
    { id: 'espera', matchId: 'm1', name: 'Espera', phone: '5491190000182', signedUpWith: 'gus', waiting: true, paid: true, split: true, cash: 5000, cashTo: 'Gustavo' },
    { id: 'nojugo', matchId: 'm1', name: 'Nojugo', phone: '5491190000183', signedUpWith: 'gus', noPlay: true, paid: true, split: true, cash: 5000, cashTo: 'Martín' },
    { id: 'bajado', matchId: 'm2', name: 'Bajado', phone: '5491190000184', signedUpWith: 'gus', confirmed: 'no', paid: true, split: true, transfer: 5000, transferTo: 'Martín' },
    { id: 'otro', matchId: 'm1', name: 'Otro', phone: '5491190000185', signedUpWith: 'mar', paid: true, split: true, cash: 5000, cashTo: 'Gustavo' },
    { id: 'gratis', matchId: 'm1', name: 'Gratis', phone: '5491190000186', signedUpWith: 'gus', freePlay: true },
    { id: 'ajeno-jug', matchId: 'ajeno', name: 'Ajeno', phone: '5491190000187', signedUpWith: 'gus', paid: true, split: true, cash: 5000, cashTo: 'Gustavo' },
  ];
  const played = new Date('2026-10-19T13:00:00-03:00');
  const months = periodBuckets({ matches, players, prices, grain: 'month', who: gus, staff, now: played });
  const oct = months.find((row) => row.key === '2026-10');
  assert.equal(oct.matches, 2);
  assert.equal(oct.players, 4);
  assert.equal(oct.signedAmount, 19000);
  const year = periodBuckets({ matches, players, prices, grain: 'year', who: gus, staff, now: played });
  assert.equal(year[0].players, 4);
  assert.equal(year[0].signedAmount, 19000);
  assert.equal(year[0].matches, 2);
});

test('Mes y Año no cuentan un partido que todavía no se jugó', () => {
  const now = new Date('2026-10-19T13:00:00-03:00');
  const later = new Date('2026-11-16T13:00:00-03:00');
  const staff = [
    { uid: 'gus', name: 'Gustavo', active: true },
    { uid: 'mar', name: 'Martín', active: true },
  ];
  const gus = { uid: 'gus', name: 'Gustavo' };
  const prices = { matchPrice: 5000, promo2Price: 9000, promo3Price: 12000 };
  const matches = [
    { id: 'jugado', date: '2026-10-15', time: '21:00', price: 5000, adders: ['*'], splitMode: 'equal' },
    { id: 'hoy', date: '2026-10-19', time: '21:00', price: 5000, adders: ['*'], splitMode: 'equal' },
    { id: 'futuro', date: '2026-10-22', time: '21:00', price: 5000, adders: ['*'], splitMode: 'equal' },
    { id: 'cancelado', date: '2026-10-12', time: '18:00', price: 5000, adders: ['*'], cancelled: true },
    { id: 'otro-mes', date: '2026-11-02', time: '21:00', price: 5000, adders: ['gus'], splitMode: 'equal' },
  ];
  const players = [
    { id: 'a', matchId: 'jugado', name: 'Ana', phone: '5491190000201', signedUpWith: 'gus', paid: true, split: true, cash: 6000, cashTo: 'Gustavo' },
    { id: 'b', matchId: 'jugado', name: 'Beto', phone: '5491190000202', signedUpWith: 'mar', paid: true, split: true, cash: 4000, cashTo: 'Martín' },
    { id: 'h', matchId: 'hoy', name: 'Hoy', phone: '5491190000203', signedUpWith: 'gus', paid: true, split: true, cash: 5000, cashTo: 'Gustavo' },
    { id: 'f', matchId: 'futuro', name: 'Futuro', phone: '5491190000204', signedUpWith: 'gus', paid: true, split: true, cash: 9000, cashTo: 'Gustavo' },
    { id: 'c', matchId: 'cancelado', name: 'Ciro', phone: '5491190000205', signedUpWith: 'gus', paid: true, split: true, cash: 5000, cashTo: 'Gustavo' },
    { id: 'n', matchId: 'otro-mes', name: 'Nov', phone: '5491190000206', signedUpWith: 'gus', paid: true, split: true, cash: 5000, cashTo: 'Gustavo' },
  ];
  const months = periodBuckets({ matches, players, prices, grain: 'month', who: gus, staff, now });
  const oct = months.find((row) => row.key === '2026-10');
  assert.equal(oct.matches, 1);
  assert.equal(oct.cancelled, 1);
  assert.equal(oct.players, 1);
  assert.equal(oct.signedAmount, 6000);
  assert.equal(months.some((row) => row.key === '2026-11'), false);
  const year = periodBuckets({ matches, players, prices, grain: 'year', who: gus, staff, now });
  assert.equal(year.length, 1);
  assert.equal(year[0].matches, 1);
  assert.equal(year[0].players, 1);
  assert.equal(year[0].signedAmount, 6000);
  const playedDay = organizerDayShare({
    matches: matches.filter((match) => match.id === 'jugado'),
    players, staff, uid: 'gus', name: 'Gustavo', now,
  });
  assert.equal(playedDay, 5000);
  assert.equal(organizerDayShare({ matches, players, staff, uid: 'gus', name: 'Gustavo', now }), playedDay);
  const shares = organizerShareByPeriod({ matches, players, staff, uid: 'gus', name: 'Gustavo', grain: 'month', now });
  assert.equal(shares.get('2026-10'), playedDay);
  assert.equal(shares.get('2026-11') || 0, 0);
  const years = organizerShareByPeriod({ matches, players, staff, uid: 'gus', name: 'Gustavo', grain: 'year', now });
  assert.equal(years.get('2026'), playedDay);
  const mid = new Date('2026-10-20T13:00:00-03:00');
  const midMonths = periodBuckets({ matches, players, prices, grain: 'month', who: gus, staff, now: mid });
  const midOct = midMonths.find((row) => row.key === '2026-10');
  assert.equal(midOct.matches, 2);
  assert.equal(midOct.players, 2);
  assert.equal(midOct.signedAmount, 11000);
  assert.equal(midMonths.some((row) => row.key === '2026-11'), false);
  const hoyShare = organizerDayShare({
    matches: matches.filter((match) => match.id === 'hoy'),
    players, staff, uid: 'gus', name: 'Gustavo', now: mid,
  });
  assert.equal(hoyShare, 2500);
  assert.equal(organizerShareByPeriod({ matches, players, staff, uid: 'gus', name: 'Gustavo', grain: 'month', now: mid }).get('2026-10'), playedDay + hoyShare);
  const laterMonths = periodBuckets({ matches, players, prices, grain: 'month', who: gus, staff, now: later });
  const laterOct = laterMonths.find((row) => row.key === '2026-10');
  assert.equal(laterOct.matches, 3);
  assert.equal(laterOct.players, 3);
  assert.equal(laterOct.signedAmount, 20000);
  assert.equal(laterMonths.find((row) => row.key === '2026-11').matches, 1);
  assert.equal(laterMonths.find((row) => row.key === '2026-11').players, 1);
  assert.equal(laterMonths.find((row) => row.key === '2026-11').signedAmount, 5000);
  const laterShare = organizerDayShare({
    matches: matches.filter((match) => match.id === 'otro-mes'),
    players, staff, uid: 'gus', name: 'Gustavo', now: later,
  });
  assert.equal(laterShare, 5000);
  const laterMonthsShare = organizerShareByPeriod({ matches, players, staff, uid: 'gus', name: 'Gustavo', grain: 'month', now: later });
  assert.equal(laterMonthsShare.get('2026-11'), laterShare);
  const futuroShare = organizerDayShare({
    matches: matches.filter((match) => match.id === 'futuro'),
    players, staff, uid: 'gus', name: 'Gustavo', now: later,
  });
  assert.equal(futuroShare, 4500);
  assert.equal(laterMonthsShare.get('2026-10'), playedDay + hoyShare + futuroShare);
});

test('un backup importado no le suma a Gustavo los lugares de Martín', () => {
  const trial = 'trial-uid-gustavo';
  const staff = [{ uid: trial, name: 'Gustavo', active: true }];
  const who = { uid: trial, name: 'Gustavo' };
  const now = new Date('2026-11-16T15:00:00-03:00');
  const prices = { matchPrice: 5000, promo2Price: 9000, promo3Price: 12000 };
  const matches = [
    { id: 'mio', date: '2026-11-02', adders: [trial], adderNames: [{ uid: trial, name: 'Gustavo' }], createdBy: 'Gustavo', createdByUid: trial, price: 5000, splitMode: 'equal' },
    { id: 'abierto', date: '2026-11-03', adders: ['*'], createdBy: 'Gustavo', createdByUid: trial, price: 5000, splitMode: 'equal' },
    { id: 'ajeno', date: '2026-11-04', adders: [trial], adderNames: [{ uid: trial, name: 'Martín' }], createdBy: 'Martín', createdByUid: trial, price: 5000, splitMode: 'equal' },
    { id: 'futuro', date: '2026-11-20', adders: [trial], adderNames: [{ uid: trial, name: 'Gustavo' }], createdBy: 'Gustavo', createdByUid: trial, price: 5000, splitMode: 'equal' },
  ];
  const players = [
    { id: 'a', matchId: 'mio', name: 'Ana', phone: '5491190000301', signedUpWith: trial, signedUpWithName: 'Gustavo', addedBy: 'Gustavo', waiting: false, paid: true, split: true, cash: 5000, cashTo: 'Gustavo' },
    { id: 'b', matchId: 'abierto', name: 'Beto', phone: '5491190000302', signedUpWith: trial, signedUpWithName: 'Gustavo', addedBy: 'Gustavo', waiting: false, paid: true, split: true, cash: 8000, cashTo: 'Gustavo' },
    { id: 'c', matchId: 'abierto', name: 'Ciro', phone: '5491190000303', signedUpWith: trial, signedUpWithName: 'Martín', addedBy: 'Martín', waiting: false, paid: true, split: true, cash: 8000, cashTo: 'Martín' },
    { id: 'd', matchId: 'ajeno', name: 'Dano', phone: '5491190000304', signedUpWith: trial, signedUpWithName: 'Martín', addedBy: 'Martín', waiting: false, paid: true, split: true, cash: 9000, cashTo: 'Martín' },
    { id: 'e', matchId: 'futuro', name: 'Eva', phone: '5491190000305', signedUpWith: trial, signedUpWithName: 'Gustavo', addedBy: 'Gustavo', waiting: false, paid: true, split: true, cash: 5000, cashTo: 'Gustavo' },
  ];
  const months = periodBuckets({ matches, players, prices, grain: 'month', who, staff, now });
  const nov = months.find((row) => row.key === '2026-11');
  assert.equal(nov.matches, 2);
  assert.equal(nov.players, 2);
  assert.equal(nov.signedAmount, 13000);
  assert.equal(matchOrganizedBy(matches[2], staff, who), false);
  assert.equal(matchOrganizedBy(matches[0], staff, who), true);
  const shares = organizerShareByPeriod({ matches, players, staff, uid: trial, name: 'Gustavo', who, grain: 'month', now });
  const ownDay = organizerDayShare({ matches: [matches[0]], players, staff, uid: trial, name: 'Gustavo', who, now });
  const openDay = organizerDayShare({ matches: [matches[1]], players, staff, uid: trial, name: 'Gustavo', who, now });
  assert.equal(ownDay, 5000);
  assert.equal(openDay, 8000);
  assert.equal(organizerDayShare({ matches: [matches[2]], players, staff, uid: trial, name: 'Gustavo', who, now }), 0);
  assert.equal(shares.get('2026-11'), ownDay + openDay);
});

test('el día cuenta los lugares que anotó y lo que pagaron, espera aparte', () => {
  const who = { uid: 'gus', name: 'Gustavo' };
  const prices = { matchPrice: 5000, promo2Price: 9000, promo3Price: 12000 };
  const matches = [
    { id: 'tarde', date: '2026-11-13', time: '18:00', price: 5000, cancelled: false },
    { id: 'temprano', date: '2026-11-13', time: '17:00', price: 5000 },
    { id: 'lluvia', date: '2026-11-13', time: '19:00', price: 5000, cancelled: true },
  ];
  const players = [
    { id: 'a', matchId: 'temprano', name: 'Ana', phone: '5491190000401', signedUpWith: 'otro', signedUpWithName: 'Gustavo', paid: true, split: true, cash: 2000, pendingTransfer: 3000 },
    { id: 'b', matchId: 'temprano', name: 'Beto', phone: '5491190000402', signedUpWith: 'mar', signedUpWithName: 'Martín', paid: true, split: true, cash: 8000 },
    { id: 'c', matchId: 'temprano', name: 'Espera', phone: '5491190000403', signedUpWith: 'gus', waiting: true, paid: true, split: true, cash: 9000 },
    { id: 'd', matchId: 'tarde', name: 'Ciro', phone: '5491190000404', signedUpWith: 'gus', addedByUid: 'gus', noPlay: true, paid: true, split: true, cash: 4000 },
    { id: 'e', matchId: 'tarde', name: 'Dano', phone: '5491190000405', signedUpWith: 'gus', freePlay: true },
    { id: 'f', matchId: 'lluvia', name: 'Eva', phone: '5491190000406', signedUpWith: 'gus', paid: true, split: true, cash: 7000 },
  ];
  const summary = daySignupSummary({ matches, players, prices, who });
  assert.deepEqual(summary.matches.map((row) => row.time), ['17:00', '18:00']);
  assert.equal(summary.matches[0].spots, 1);
  assert.equal(summary.matches[0].paid, 5000);
  assert.equal(summary.matches[1].spots, 2);
  assert.equal(summary.matches[1].paid, 4000);
  assert.equal(summary.spots, 3);
  assert.equal(summary.paid, 9000);
});

test('el domingo 15/11 no pasa de 14 lugares por $5000', () => {
  const who = { uid: 'gus', name: 'Gustavo' };
  const staff = [
    { uid: 'gus', name: 'Gustavo', active: true },
    { uid: 'mar', name: 'Martín', active: true },
  ];
  const own = (id, time) => ({
    id, date: '2026-11-15', time, capacity: 14, perTeam: 7, price: 5000,
    adders: ['gus'], adderNames: [{ uid: 'gus', name: 'Gustavo' }], createdBy: 'Gustavo', createdByUid: 'gus',
  });
  const matches = [
    own('m1', '17:00'),
    own('m2', '18:00'),
    { id: 'ajeno', date: '2026-11-15', time: '19:00', capacity: 14, perTeam: 7, price: 5000, adders: ['mar'], adderNames: [{ uid: 'mar', name: 'Martín' }], createdBy: 'Martín', createdByUid: 'mar' },
  ];
  const players = [];
  for (const id of ['m1', 'm2']) {
    for (let i = 0; i < 14; i++) {
      players.push({ id: `${id}-l${i}`, matchId: id, name: `Lista ${i}`, signedUpWith: 'gus', signedUpWithName: 'Gustavo', createdAt: i, paid: true, split: true, cash: 5000 });
    }
    for (let i = 0; i < 6; i++) {
      players.push({ id: `${id}-x${i}`, matchId: id, name: `Sobra ${i}`, signedUpWith: 'gus', signedUpWithName: 'Gustavo', createdAt: 100 + i, paid: true, split: true, cash: 5000 });
    }
    for (let i = 0; i < 4; i++) {
      players.push({ id: `${id}-w${i}`, matchId: id, name: `Espera ${i}`, signedUpWith: 'gus', signedUpWithName: 'Gustavo', waiting: true, createdAt: 200 + i, paid: true, split: true, cash: 5000 });
    }
    for (let i = 0; i < 3; i++) {
      players.push({ id: `${id}-n${i}`, matchId: id, name: `Nojugo ${i}`, signedUpWith: 'gus', signedUpWithName: 'Gustavo', noPlay: true, createdAt: 300 + i, paid: true, split: true, cash: 5000 });
    }
    players.push({ id: `${id}-lopez`, matchId: id, name: 'Lopez', signedUpWith: 'gus', signedUpWithName: 'Gustavo López', createdAt: 400, paid: true, split: true, cash: 5000 });
  }
  for (let i = 0; i < 14; i++) {
    players.push({ id: `aj-${i}`, matchId: 'ajeno', name: `Ajeno ${i}`, signedUpWith: 'mar', signedUpWithName: 'Martín', createdAt: i, paid: true, split: true, cash: 5000 });
  }
  const mine = matches.filter((item) => item.id !== 'ajeno');
  const summary = daySignupSummary({ matches: mine, players, who });
  assert.equal(summary.matches.length, 2);
  assert.equal(summary.matches[0].spots, 17);
  assert.equal(summary.matches[0].paid, 85000);
  assert.equal(summary.matches[1].spots, 17);
  assert.equal(summary.matches[1].paid, 85000);
  assert.equal(summary.spots, 34);
  assert.equal(summary.paid, 170000);
  const listed = mine.flatMap((item) => countedForMoney(players, item));
  const share = organizerDayShare({
    matches: mine,
    players: listed,
    staff,
    uid: 'gus',
    name: 'Gustavo',
    now: new Date('2026-11-16T15:00:00-03:00'),
  });
  assert.equal(share, 170000);
  const withWait = matchTake({
    match: own('m1', '17:00'),
    players,
    matches,
    prices: { matchPrice: 5000, promo2Price: 9000, promo3Price: 12000 },
  });
  assert.equal(withWait.collected, 120000);
  assert.equal(withWait.pending, 0);
  assert.equal(organizerReceipts([
    { signedUpWith: 'gus', waiting: true, paid: true, split: true, cash: 9000, cashTo: 'Gustavo' },
    { signedUpWith: 'gus', paid: true, split: true, cash: 5000, cashTo: 'Gustavo' },
  ], who).cash, 5000);
  const loose = daySignupSummary({
    matches: [own('uno', '17:00')],
    players: [
      { id: 'g', matchId: 'uno', signedUpWith: 'otro', signedUpWithName: 'Gus', createdAt: 1, paid: true, split: true, cash: 5000 },
      { id: 'gl', matchId: 'uno', signedUpWith: 'gus', signedUpWithName: 'Gustavo López', createdAt: 2, paid: true, split: true, cash: 5000 },
    ],
    who,
  });
  assert.equal(loose.spots, 1);
  assert.equal(loose.paid, 5000);
});

test('suelen jugar cuenta el mismo día y hora de los últimos 3 meses', () => {
  const today = '2026-10-19';
  const match = { id: 'hoy', date: '2026-10-22', time: '21:00' };
  const matches = [
    match,
    { id: 't1', date: '2026-10-15', time: '21:00' },
    { id: 't2', date: '2026-10-08', time: '21:00' },
    { id: 't3', date: '2026-10-01', time: '21:00' },
    { id: 'otra', date: '2026-10-15', time: '18:00' },
    { id: 'viejo', date: '2026-07-16', time: '21:00' },
    { id: 'espera', date: '2026-09-24', time: '21:00' },
    { id: 'lluvia', date: '2026-09-17', time: '21:00', cancelled: true },
    { id: 'lluvia-otra', date: '2026-09-17', time: '18:00', cancelled: true },
    { id: 'lluvia-vieja', date: '2026-06-18', time: '21:00', cancelled: true },
  ];
  const mine = { signedUpWith: 'gus' };
  const players = [
    { id: 'ana-hoy', matchId: 'hoy', name: 'Ana', phone: '5491111111111', ...mine },
    { id: 'ana-1', matchId: 't1', name: 'Ana', phone: '5491111111111', ...mine },
    { id: 'ana-2', matchId: 't2', name: 'Ana', phone: '5491111111111', ...mine },
    { id: 'beto-1', matchId: 't1', name: 'Beto', phone: '5491122222222', ...mine },
    { id: 'beto-2', matchId: 't3', name: 'Beto', phone: '5491122222222', ...mine },
    { id: 'luz', matchId: 'espera', name: 'Luz', phone: '5491155555555', waiting: true, ...mine },
    { id: 'ajeno', matchId: 't1', name: 'Ajeno', phone: '5491166666666', signedUpWith: 'mar' },
    { id: 'ciro', matchId: 'otra', name: 'Ciro', phone: '5491133333333', ...mine },
    { id: 'viejo', matchId: 'viejo', name: 'Viejo', phone: '5491144444444', ...mine },
    { id: 'ana-lluvia', matchId: 'lluvia', name: 'Ana', phone: '5491111111111', ...mine },
    { id: 'beto-lluvia', matchId: 'lluvia', name: 'Beto', phone: '5491122222222', ...mine },
    { id: 'nube', matchId: 'lluvia', name: 'Nube', phone: '5491177777777', ...mine },
    { id: 'espera-lluvia', matchId: 'lluvia', name: 'Espera', phone: '5491188888888', waiting: true, ...mine },
    { id: 'ajeno-lluvia', matchId: 'lluvia', name: 'Ajeno Lluvia', phone: '5491199999999', signedUpWith: 'mar' },
    { id: 'otra-lluvia', matchId: 'lluvia-otra', name: 'Otra Lluvia', phone: '5491100000000', ...mine },
    { id: 'vieja-lluvia', matchId: 'lluvia-vieja', name: 'Vieja Lluvia', phone: '5491100000001', ...mine },
    { id: 'inv', matchId: 't1', name: 'Invitado 1', phone: '', invitedBy: 'beto-1', invitedByName: 'Beto', guestAuto: true, ...mine },
    { id: 'amigo', matchId: 't2', name: 'Amigo 2', phone: '5491133330000', invitedBy: 'ana-1', guestAuto: true, ...mine },
    { id: 'primo', matchId: 't1', name: 'Primo Real', phone: '5491141000099', invitedBy: 'beto-1', ...mine },
  ];
  const rows = usualPlayers({ match, matches, players, today, who: { uid: 'gus', name: 'Gustavo' } });
  assert.deepEqual(rows.map((row) => [row.name, row.count]), [['Beto', 3], ['Espera', 1], ['Luz', 1], ['Nube', 1], ['Primo Real', 1]]);
  assert.equal(rows.some((row) => row.name === 'Invitado 1' || row.name === 'Amigo 2'), false);
  const roster = [{ id: 'r-ana', name: 'Ana', phone: '5491111111111' }];
  const pending = players.filter((player) => player.id !== 'ana-hoy').concat({
    id: 'ana-pend', matchId: 'hoy', name: 'Ana', rosterId: 'r-ana', tentative: true, selfSignup: true, ...mine,
  });
  const waiting = players.filter((player) => player.id !== 'beto-1' || player.matchId !== 'hoy').concat({
    id: 'beto-hoy', matchId: 'hoy', name: 'Beto', phone: '5491122222222', waiting: true, ...mine,
  });
  assert.equal(usualPlayers({ match, matches, players: pending, roster, today, who: { uid: 'gus', name: 'Gustavo' } }).some((row) => row.name === 'Ana'), false);
  assert.equal(usualPlayers({ match, matches, players: waiting, roster, today, who: { uid: 'gus', name: 'Gustavo' } }).some((row) => row.name === 'Beto'), false);
  const gone = usualPlayers({
    match, matches, roster, today, who: { uid: 'gus', name: 'Gustavo' },
    players: pending.filter((player) => player.id !== 'ana-pend'),
  });
  assert.equal(gone.some((row) => row.name === 'Ana'), true);
});

test('Me debe cuenta solo partidos ya jugados y el efectivo del día junta a Gus', () => {
  const now = Date.parse('2026-10-19T13:00:00-03:00');
  const who = { uid: 'gustavo', name: 'Gustavo' };
  const matches = [
    { id: 'pasado', date: '2026-10-18', time: '21:00', price: 5000 },
    { id: 'hoy-tarde', date: '2026-10-19', time: '21:00', price: 5000 },
    { id: 'hoy-manana', date: '2026-10-19', time: '10:00', price: 4000 },
    { id: 'cancelado', date: '2026-10-17', time: '20:00', price: 5000, cancelled: true },
    { id: 'otro', date: '2026-10-18', time: '18:00', price: 5000 },
  ];
  assert.equal(matchDebtCounts(matches[0], now), true);
  assert.equal(matchDebtCounts(matches[1], now), false);
  assert.equal(matchDebtCounts(matches[2], now), true);
  assert.equal(matchDebtCounts(matches[3], now), false);
  const person = { id: 'r1', name: 'Ana', phone: '5491111111111' };
  const players = [
    { id: 'a', matchId: 'pasado', name: 'Ana', phone: '5491111111111', rosterId: 'r1', signedUpWith: 'gustavo', signedUpWithName: 'Gustavo' },
    { id: 'b', matchId: 'hoy-tarde', name: 'Ana', phone: '5491111111111', rosterId: 'r1', signedUpWithName: 'Gus' },
    { id: 'c', matchId: 'hoy-manana', name: 'Otro Día', phone: '5491144444444', signedUpWith: 'gustavo' },
    { id: 'd', matchId: 'cancelado', name: 'Ana', phone: '5491111111111', rosterId: 'r1', signedUpWith: 'gustavo' },
    { id: 'e', matchId: 'otro', name: 'Beto', phone: '5491122222222', signedUpWith: 'martin', signedUpWithName: 'Martín', paid: true, split: true, cash: 2500, cashTo: 'Gus' },
    { id: 'f', matchId: 'pasado', name: 'Ciro', phone: '5491133333333', signedUpWith: 'martin', paid: true, split: true, cash: 1000, cashTo: 'Gustavo' },
  ];
  const debt = playerDebt({ person, players, matches, prices: { matchPrice: 5000 }, organizer: who, playedOnly: true, now });
  assert.equal(debt.total, 5000);
  assert.deepEqual(debt.rows.map((row) => row.matchId), ['pasado']);
  assert.equal(playerDebt({ person, players, matches, prices: { matchPrice: 5000 }, organizer: who }).rows.some((row) => row.matchId === 'hoy-tarde'), true);
  assert.equal(organizerDayCash(players, matches, '2026-10-18', who), 3500);
  assert.equal(organizerDayCash(players, matches, '2026-10-19', who), 0);
});

test('el nombre capitaliza cada palabra sin tocar el resto', () => {
  assert.equal(capitalizeWords('juan pérez'), 'Juan Pérez');
  assert.equal(capitalizeWords('JUAN garcía'), 'JUAN García');
  assert.equal(cleanShortName('  tito   '), 'Tito');
});

test('el recordatorio de deuda dice los partidos si debe más de uno', () => {
  const now = new Date('2026-10-19T13:00:00-03:00');
  assert.equal(transferReminderText('Ana', 'de hoy'), 'Qué tal Ana? No te olvides de transferirme el partido de hoy porfa');
  assert.equal(transferReminderText('Ana', 'de hoy', 2), 'Qué tal Ana? No te olvides de transferirme los partidos porfa');
  assert.equal(
    transferReminderText('Ana', 'del sábado', ['2026-10-17', '2026-10-17'], now),
    'Qué tal Ana? No te olvides de transferirme los partidos del sábado porfa',
  );
  assert.equal(
    transferReminderText('Ana', 'de ayer', ['2026-10-11', '2026-10-18', '2026-10-17', '2026-10-12', '2026-10-17'], now),
    'Qué tal Ana? No te olvides de transferirme los partidos de ayer, del sábado, del lunes y del 11/10 porfa',
  );
});

test('confirmar a mano es el mismo sí que el link y se puede deshacer', async () => {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  store.key = 'f7c-test-attendance';
  store.setActor({ uid: 'gustavo', name: 'Gustavo', role: 'admin' });
  const matchId = await store.addMatch({ date: '2026-11-20', time: '21:00', price: 5000, capacity: 14 }, 'Gustavo');
  const playerId = await store.addPlayer({ id: matchId, date: '2026-11-20', price: 5000, capacity: 14 }, { name: 'Nico Confirma', phone: '11 5555-0191' }, 'Gustavo');
  await store.setAttendance(playerId, 'si');
  const db = JSON.parse(mem.get(store.key));
  assert.equal(db.players[playerId].confirmed, 'si');
  assert.equal(typeof db.players[playerId].confirmedAt, 'number');
  const card = db.confirmations[db.players[playerId].confirmToken];
  assert.equal(card.confirmed, 'si');
  const shown = overlayConfirmations([{ ...db.players[playerId], id: playerId }], [{ ...card, id: db.players[playerId].confirmToken }]);
  assert.equal(shown[0].confirmed, 'si');
  assert.equal(confirmSummary(shown).si, 1);
  await store.setAttendance(playerId, null);
  const undone = JSON.parse(mem.get(store.key));
  assert.equal(undone.players[playerId].confirmed, undefined);
  assert.equal(undone.confirmations[undone.players[playerId].confirmToken].confirmed, null);
  const cleared = overlayConfirmations(
    [{ ...undone.players[playerId], id: playerId }],
    [{ ...undone.confirmations[undone.players[playerId].confirmToken], id: undone.players[playerId].confirmToken }],
  );
  assert.equal(cleared[0].confirmed, undefined);
  assert.equal(confirmSummary(cleared).si, 0);
});

test('dos toques seguidos suman dos goles y dos al tanteador', async () => {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = createDemoStore();
  store.key = 'f7c-test-goals';
  store.setActor({ uid: 'gustavo', name: 'Gustavo', role: 'admin' });
  const matchId = await store.addMatch({ date: '2026-11-21', time: '21:00', price: 5000, capacity: 14 }, 'Gustavo');
  const playerId = await store.addPlayer({ id: matchId, date: '2026-11-21', price: 5000, capacity: 14 }, { name: 'Goleador', phone: '' }, 'Gustavo');
  await store.adjustGoals(playerId, 1);
  await store.adjustGoals(playerId, 1);
  await store.adjustScore(matchId, 'bib', 1, 'Gustavo');
  await store.adjustScore(matchId, 'bib', 1, 'Gustavo');
  const db = JSON.parse(mem.get(store.key));
  assert.equal(db.players[playerId].goals, 2);
  assert.equal(db.matches[matchId].score.bib, 2);
});

test('elegir un agendado vincula al invitado y un texto suelto no', () => {
  const person = { id: 'r1', name: 'Ernesto Pérez', shortName: 'tito', phone: '5491111112222', phoneKey: 'abc', hasPhone: true, phoneShared: true };
  const linked = attachRosterGuest({ name: 'Ernesto Pérez', guestAuto: false }, person);
  assert.equal(linked.rosterId, 'r1');
  assert.equal(linked.shortName, 'Tito');
  assert.equal(linked.phone, '5491111112222');
  assert.equal(linked.phoneShared, true);
  const typed = attachRosterGuest({ name: 'Otro nombre', guestAuto: false }, person);
  assert.equal(typed.rosterId, undefined);
  assert.equal(typed.name, 'Otro nombre');
  const empty = attachRosterGuest({ name: 'Invitado 1', guestAuto: true }, person);
  assert.equal(empty.guestAuto, true);
  assert.equal(empty.rosterId, undefined);
});

test('el cartel de las 2 horas nombra solo a quien no confirmó', () => {
  const rows = unconfirmedForReminder([
    { id: 'a', name: 'Ana', confirmed: 'si' },
    { id: 'b', name: 'Beto' },
    { id: 'c', name: 'Ciro', confirmed: 'no' },
    { id: 'd', name: 'Dani', waiting: true },
    { id: 'e', name: 'Eva', noPlay: true },
  ]);
  assert.deepEqual(rows.map((row) => row.name), ['Beto']);
});

test('el medidor no escribe seguido ni con la app oculta', () => {
  assert.equal(USAGE_FLUSH_MS, 10 * 60 * 1000);
  const now = 1_000_000;
  assert.equal(usageFlushDecision({ reason: 'timer', hidden: false, hasDelta: false, now }), 'skip');
  assert.equal(usageFlushDecision({ reason: 'timer', hidden: true, hasDelta: true, now }), 'skip');
  assert.equal(usageFlushDecision({ reason: 'hide', hidden: true, hasDelta: false, now }), 'skip');
  assert.equal(usageFlushDecision({ reason: 'hide', hidden: true, hasDelta: true, lastFlushAt: now - 1000, now }), 'flush');
  assert.equal(usageFlushDecision({ reason: 'timer', hidden: false, hasDelta: true, lastFlushAt: now - 60_000, now }), 'wait');
  assert.equal(usageFlushDecision({ reason: 'timer', hidden: false, hasDelta: true, lastFlushAt: now - USAGE_FLUSH_MS, now }), 'flush');
  assert.equal(usageFlushDecision({ reason: 'timer', hidden: false, hasDelta: true, lastFlushAt: 0, now }), 'flush');
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  const store = readFileSync(new URL('../js/store.js', import.meta.url), 'utf8');
  assert.equal(app.includes('backfillConfirmTokens'), false);
  assert.equal(app.includes('scheduleRetroactiveAutoCredit() {\n  // El pase de crédito'), true);
  assert.match(store, /_backfillMatches\(docs\) \{/);
  assert.equal(store.includes('_appendLogs') && /_backfillMatches\(docs\) \{[\s\S]*?\n  \}/.exec(store)[0].includes('_appendLogs'), false);
  assert.equal(store.includes("_widenFromMatches(this._buckets.matches.history);\n      this._backfillMatches"), false);
  assert.match(store, /async _migrateContacts\(\) \{[\s\S]*?return;/);
  assert.equal(store.includes('this._migrated.delete(tag)'), false);
});

test('un partido próximo sin playerVisible se marca visible una sola vez y no entra al registro', async () => {
  const today = '2026-11-17';
  const his = { id: 'hoy', date: today, createdByUid: 'gus', viewers: ['*'] };
  assert.deepEqual(playerVisibleBackfill(his, { uid: 'gus', today }), { id: 'hoy', patch: { playerVisible: true } });
  assert.equal(playerVisibleBackfill({ ...his, playerVisible: false }, { uid: 'gus', today }), null);
  const off = playerVisibleBackfill({ id: 'off', date: today, createdByUid: 'gus', viewers: ['*'], playerVisible: false, playerKey: 'tokendegustavolargo1234' }, { uid: 'gus', today, shareToken: 'tokendegustavolargo1234' });
  assert.equal(off.patch.playerVisible, undefined);
  assert.equal(off.patch.playerKey, '');
  assert.equal(playerVisibleBackfill({ ...his, playerVisible: true }, { uid: 'gus', today }), null);
  assert.equal(playerVisibleBackfill({ ...his, createdByUid: 'martin' }, { uid: 'gus', today }), null);
  assert.equal(playerVisibleBackfill({ ...his, date: '2026-11-16' }, { uid: 'gus', today }), null);
  assert.deepEqual(playerVisibleBackfill({ id: 'libre', date: today, createdByUid: 'gus' }, { uid: 'gus', today }).patch, { playerVisible: true, viewers: ['*'] });
  assert.deepEqual(playerVisibleBackfill({ id: 'solo', date: today, createdByUid: 'gus', viewers: ['gus'] }, { uid: 'gus', today }).patch, { playerVisible: true });
  const token = 'tokendegustavolargo1234';
  assert.deepEqual(playerVisibleBackfill({ id: 'propia', date: today, createdByUid: 'gus', viewers: ['gus'], adders: ['gus'], solo: false, playerVisible: true }, { uid: 'gus', today, shareToken: token }).patch, { playerKey: token });
  const store = new FirebaseStore();
  store.actor = { uid: 'gus', name: 'Gustavo', role: 'organizer' };
  store.db = {};
  store._queryDay = today;
  store._backfilled = new Set();
  store._appendLogs = async () => { throw new Error('registro'); };
  const writes = [];
  let commits = 0;
  store.fs = {
    doc(_db, ...parts) { return { path: parts.join('/') }; },
    writeBatch() {
      const batch = [];
      return {
        update(ref, patch) { batch.push({ path: ref.path, patch }); },
        commit() { commits += 1; writes.push(...batch); return Promise.resolve(); },
      };
    },
  };
  const docs = [
    { id: 'hoy', data: () => ({ date: today, createdByUid: 'gus', viewers: ['*'] }) },
    { id: 'oculto', data: () => ({ date: today, createdByUid: 'gus', viewers: ['*'], playerVisible: false }) },
    { id: 'ajeno', data: () => ({ date: today, createdByUid: 'martin', viewers: ['*'] }) },
    { id: 'viejo', data: () => ({ date: '2026-11-01', createdByUid: 'gus', viewers: ['*'] }) },
    { id: 'por-nombre', data: () => ({ date: today, createdBy: 'Gus', viewers: ['*'] }) },
  ];
  store._backfillMatches(docs);
  store._backfillMatches(docs);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(commits, 1);
  assert.deepEqual(writes, [
    { path: 'matches/hoy', patch: { playerVisible: true } },
    { path: 'matches/por-nombre', patch: { createdByUid: 'gus', playerVisible: true } },
  ]);
});

test('si la consulta de la ficha falla, avisa en la página', () => {
  const store = new FirebaseStore();
  store.db = {};
  store.fs = {
    doc(_db, col, id) { return { path: `${col}/${id}` }; },
    collection(_db, col) { return { path: col }; },
    query(ref, ...parts) { return { path: ref.path, parts }; },
    where(field, op, value) { return { field, op, value }; },
    orderBy(field, dir) { return { orderBy: field, dir }; },
    limit(n) { return { limit: n }; },
    onSnapshot(ref, next, error) {
      queueMicrotask(() => {
        if (ref.path === 'matches') error({ code: 'failed-precondition', message: 'falta índice' });
        else if (String(ref.path).startsWith('roster/')) next({ exists: () => true, id: 'ficha', data: () => ({ name: 'Cristian', holders: ['org'] }) });
        else next({ docs: [], metadata: { fromCache: false } });
      });
      return () => {};
    },
  };
  store._listenGuest('fichaCristian');
  return new Promise((resolve) => setTimeout(resolve, 20)).then(() => {
    assert.equal(store.state.guestMatchError, 'No se pudieron cargar los partidos.');
    assert.deepEqual(store.state.matches, []);
  });
});

test('al abrir no se reescriben los contadores y el límite diario se avisa', async () => {
  assert.deepEqual(playerCountSweep(), []);
  assert.equal(RECENT_LISTEN_DAYS, 120);
  assert.equal(recentCutoff('2026-11-10'), '2026-07-13');
  assert.throws(() => refuseRealTarget('https://gustavofarg-hash.github.io/futbol-colegiales/prueba/'), /no abren el sitio publicado/);
  assert.throws(() => refuseRealTarget('https://gustavofarg-hash.github.io/partidos/prueba/'), /no abren el sitio publicado/);
  assert.throws(() => refuseRealTarget('http://127.0.0.1:8080/?project=mis-partidos-prueba'), /no abren el sitio publicado/);
  assert.doesNotThrow(() => refuseRealTarget('http://127.0.0.1:18431/'));
  const previousEmulator = process.env.FIRESTORE_EMULATOR_HOST;
  delete process.env.FIRESTORE_EMULATOR_HOST;
  assert.throws(() => refuseUnlessEmulator(), /FIRESTORE_EMULATOR_HOST/);
  if (previousEmulator) process.env.FIRESTORE_EMULATOR_HOST = previousEmulator;
  assert.equal(PLAYER_LISTEN, 400);
  assert.equal(CONFIRM_LISTEN, 200);
  assert.equal(writeFailureText({ code: 'resource-exhausted' }), 'No se pudo guardar: se alcanzó el límite diario de Firebase');
  assert.equal(writeFailureText({ code: 'resource_exhausted' }), 'No se pudo guardar: se alcanzó el límite diario de Firebase');
  assert.equal(writeFailureText({ code: 'permission-denied', message: 'resource-exhausted' }), 'No se pudo guardar: Firebase rechazó el permiso');
  assert.equal(writeFailureText({ code: 'failed-precondition', message: 'falta índice' }), 'No se pudo guardar: failed-precondition: falta índice');
  assert.equal(writeFailureText({ code: 'permission-denied' }), 'No se pudo guardar: Firebase rechazó el permiso');
  assert.equal(writeFailureText({ code: 'deadline-exceeded' }), 'No se pudo guardar: la base no respondió.');
  assert.equal(nextPlayerCount(-1, 1), 0);
  assert.equal(nextPlayerCount(-1, 0), 0);
  assert.equal(nextPlayerCount(-1, 3), 2);
  assert.equal(nextPlayerCount(1, 4), 5);
  const store = readFileSync(new URL('../js/store.js', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.equal(store.includes('_reconcilePlayerCounts'), false);
  assert.equal(store.includes('fs.increment(delta)'), false);
  assert.equal(store.includes("where(field, '>=', cutoff)"), true);
  assert.match(app, /withWriteTimeout\(p\)/);
  assert.match(app, /writeFailureText\(e\)/);
  assert.equal(quotaDay(new Date('2026-11-10T04:30:00-03:00')), '2026-11-09');
  assert.equal(quotaDay(new Date('2026-11-10T05:30:00-03:00')), '2026-11-10');
  assert.equal(usageLevel(35000, 50000), 'warn');
  assert.equal(usageLevel(45000, 50000), 'hot');
  assert.equal(usageLevel(1000, 50000), 'ok');
  assert.match(usageSummary({ reads: 1200, writes: 40, deletes: 2 }), /Hoy \(se renueva a las 05:00\): 1\.200 lecturas de 50\.000 · 40 escrituras de 20\.000 · 2 borrados de 20\.000/);
  const meter = new UsageMeter();
  const fake = {
    onSnapshot: (_ref, next) => { next({ metadata: { fromCache: true }, docChanges: () => [{}, {}] }); return () => {}; },
    getDocs: async () => ({ metadata: { fromCache: false }, docChanges: () => [1, 2, 3, 4] }),
    getDoc: async () => ({ exists: () => false, metadata: { fromCache: false } }),
    setDoc: async () => {},
    updateDoc: async () => {},
    addDoc: async () => {},
    deleteDoc: async () => {},
    writeBatch: () => ({ set() {}, update() {}, delete() {}, async commit() {} }),
  };
  const wrapped = meterFirestore(fake, meter);
  wrapped.onSnapshot({}, () => {});
  assert.equal(meter.pending.reads, 0);
  await wrapped.getDocs({});
  assert.equal(meter.pending.reads, 4);
  await wrapped.setDoc({ path: 'usage/2026-11-10' }, {});
  await wrapped.setDoc({ path: 'matches/x' }, {});
  assert.equal(meter.pending.writes, 1);
  const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  assert.match(rules, /match \/usage\/\{day\}/);
  assert.match(rules, /allow read: if isAdmin\(\);/);
  assert.match(rules, /allow create, update: if signedIn\(\)/);
});

test('la promo 2x9000 no es deuda si el otro partido del día todavía no está', () => {
  const prices = { matchPrice: 5000, promo2Price: 9000, promo3Price: 12000 };
  const day = [
    { id: 'a', date: '2026-09-30', time: '19:00' },
    { id: 'b', date: '2026-09-30', time: '21:00' },
  ];
  const paid = {
    id: 'pa', matchId: 'a', name: 'Promo Par', paid: true, split: true, cash: 4500, transfer: 0, fromCredit: 0,
  };
  const pair = { ...paid, id: 'pb', matchId: 'b' };
  assert.equal(chunkList(['a', 'a', 'b'], 30).length, 1);
  assert.equal(chunkList(Array.from({ length: 31 }, (_, i) => `m${i}`), 30).length, 2);
  assert.deepEqual(rosterDatesOf(day), ['2026-09-30']);
  const covered = new Set(['a']);
  const settled = new Set(['2026-09-30']);
  const watch = new Set(['2026-09-30']);
  assert.equal(dayMoneyReady('2026-09-30', day, covered, settled), false);
  assert.equal(amountOwed(paid, {
    players: [paid], matches: day, prices, watch, covered, settledDates: settled,
  }), 0);
  assert.equal(amountOwed(paid, {
    players: [paid], matches: day, prices, watch, covered, settledDates: new Set(),
  }), 0);
  assert.equal(amountOwed(paid, { players: [paid], matches: [day[0]], prices }), 500);
  const both = new Set(['a', 'b']);
  assert.equal(dayMoneyReady('2026-09-30', day, both, settled), true);
  assert.equal(amountOwed(paid, {
    players: [paid, pair], matches: day, prices,
    watch: new Set(['2026-09-30']), covered: both, settledDates: settled,
  }), 0);
  assert.equal(amountOwed(pair, {
    players: [paid, pair], matches: day, prices,
    watch: new Set(['2026-09-30']), covered: both, settledDates: settled,
  }), 0);
});

test('el historial pide los jugadores de los partidos en pantalla, no los 400 más nuevos', () => {
  const store = new FirebaseStore();
  store.actor = { uid: 'gus', name: 'Gustavo', role: 'admin' };
  store.db = {};
  store._queryDay = '2026-11-18';
  store._buckets = { matches: { history: [], opened: [] }, players: { narrow: [] }, confirmations: {} };
  store.state = {
    matches: [], players: [], confirmations: [], compensations: [],
    rosterWatch: [], rosterCovered: [], rosterDates: [], rosterError: '',
  };
  store.listeners = new Set();
  const queries = [];
  const pair = [
    { id: 'early', date: '2026-09-30', time: '19:00' },
    { id: 'late', date: '2026-09-30', time: '21:00' },
  ];
  const players = [];
  for (const match of pair) {
    for (let n = 0; n < 14; n += 1) {
      const promo = n === 0;
      players.push({
        id: `${match.id}-${n}`,
        matchId: match.id,
        name: promo ? 'Promo Par' : `Jugador ${n}`,
        viewers: ['*'],
        paid: true,
        split: true,
        cash: promo ? 4500 : 5000,
        transfer: 0,
        fromCredit: 0,
      });
    }
  }
  store._buckets.players.narrow = players.filter((player) => player.id === 'early-0');
  store.fs = {
    collection(_db, name) { return { path: name }; },
    query(ref, ...parts) { return { path: ref.path, parts }; },
    where(field, op, value) { return { field, op, value }; },
    onSnapshot(ref, next) {
      queries.push({ ref, next });
      const inn = (ref.parts || []).find((part) => part.op === 'in');
      if (ref.path === 'matches') {
        next({ docs: pair.map((match) => ({ id: match.id, data: () => match })) });
      } else if (ref.path === 'players' && inn) {
        const ids = new Set(inn.value);
        next({ docs: players.filter((player) => ids.has(player.matchId)).map((player) => ({ id: player.id, data: () => player })) });
      } else next({ docs: [] });
      return () => {};
    },
  };
  store._buckets.matches.history = pair;
  store._armRoster();
  const partsOf = (query) => query.ref.parts || [];
  assert.equal(queries.some((query) => partsOf(query).some((part) => part.limit)), false);
  const playerQuery = queries.find((query) => query.ref.path === 'players' && partsOf(query).some((part) => part.field === 'matchId' && part.op === 'in'));
  assert.ok(playerQuery);
  assert.deepEqual(partsOf(playerQuery).find((part) => part.field === 'matchId').value, ['early', 'late']);
  assert.equal(store.state.rosterCovered.includes('early') && store.state.rosterCovered.includes('late'), true);
  const early = store.state.players.filter((player) => player.matchId === 'early');
  const late = store.state.players.filter((player) => player.matchId === 'late');
  assert.equal(early.length, 14);
  assert.equal(late.length, 14);
  const prices = { matchPrice: 5000, promo2Price: 9000, promo3Price: 12000 };
  const promo = store.state.players.find((player) => player.id === 'early-0');
  assert.equal(amountOwed(promo, {
    players: store.state.players,
    matches: store.state.matches,
    prices,
    watch: new Set(store.state.rosterWatch),
    covered: new Set(store.state.rosterCovered),
    settledDates: new Set(store.state.rosterDates),
  }), 0);
  const playerQueries = () => queries.filter((query) => query.ref.path === 'players' && partsOf(query).some((part) => part.field === 'matchId')).length;
  const before = playerQueries();
  for (const query of queries.filter((item) => item.ref.path === 'matches')) {
    query.next({ docs: pair.map((match) => ({ id: match.id, data: () => match })) });
  }
  assert.equal(playerQueries(), before);
});
