import { ACCESS_CODE, VENUE } from '../config.js';
import * as appConfig from '../config.js';
import { createStore, moveDestinationMatches, planMoveToOtherMatch } from './store.js';
import { usageLevel, usageSummary, usageTotals, writeFailureText } from './usage.js';
import { ORG_COLORS, missingOrgColors, orgColorAttrs, orgColorFor, orgColorMap, orgColorRecord } from './org-colors.js';
import { effectiveGuestLimit, guestLimitFrom, guestsOfHost, GUEST_BRAKE_TEXT, GUEST_LIMIT_TEXT, GUEST_NAME_REQUIRED_TEXT, alreadyInMatchNames, freeSpotsForGroup, groupNoticeText, guestSignupLabel, laterGuestLabel, dropNoticeText, guestPickList, GUEST_PICK_TITLE, guestPickAvailable, createGuestPickTap, joinNames, guestEntry, guestLabels, guestBookView, foldGuestName } from './self-guests.js';
import { friendsOf, searchFriendCandidates } from './friends.js';
import { confirmedLabel, countRepairPatch } from './self-signup.js';
import { confirmedTitular, SELF_PAY_DEFAULTS, SELF_PAY_KEYS, SELF_PAY_LABELS, selfPayLines, selfPayShowFrom } from './self-pay.js';
import { firstEligibleWaiting, OVERLAP_ORGANIZER_TEXT } from './overlap.js';
import { AUTO_DROP_TITLE, autoDropCandidates, toggleAutoDropId } from './auto-drop.js';
import { nextNotifyState, notifyChecked, readNotifyState, writeNotifyState } from './player-notify.js';
import { normalizePhone, displayFromWa, WA_CHOICE_KEY, waSendUrl } from './phone.js';
import { usualPlayers } from './regulars.js';
import {
  todayISO, weekdayOf, labelDate, numericDate, weekdayDate, matchSwitchLabel, matchTitleLabel, addDays, compensationWhen, shortHour, clockTime, capitalize, relativeLabel, attendanceWhen, toEpoch, transferReminderText, transferReminderWhen,
  DIAS_CORTOS, MESES_CORTOS,
} from './dates.js';
import { partsAfterOldDebt, pendingAfterSettle, autoCreditExcess, autoCreditTake, awaitingItems, awaitingWarningText, awaitingItemText, awaitingText, awaitingWithout, splitKeptNew, buildReceiptParts, keepPartsOrder, canCancelAwaiting, collectedLine, foreignAwaitingAuthors, formatARS, isFreePlay, mineAddedLabel, organizerDayCash, organizerReceipts, parseAmount, payBatchCollectorNames, payBatchAddedPending, payBatchPendingPeers, payBatchSnapshot, findPlayerPayBatch, paymentFailureText, paymentCollectorLines, paymentHeadline, paymentParts, paymentRecord, paymentShares, paymentStatusText, paymentWithoutShare, pendingStatusText, revertPayBatch, samePaySnapshot, hasPaymentDirection, settleOldestDebts, settlementSummary, splitLeftoverCredit, writePaymentsInOrder, annulCreditDeltas } from './payments.js';
import { moveWaiting, nextWaitOrder, overflowPatches, rosterSplit, sortWaiting } from './waiting.js';
import {
  attendanceMessage, cancelLinks, confirmPageUrl, confirmStatus, confirmSummary, matchesCrossingReminderWindow, upcomingConfirmSlots,
  needsReminderBanner, playersForOrganizer, promotionMessage, reminderDueAt, reminderLinks, reminderProgress, unconfirmedForReminder,
  withAgendaPhones,
} from './reminders.js';
import { PRIVATE_WA_TEXT, followRosterRedirect } from './privacy.js';
import { playerMoreItems, playerShareTarget } from './player-more.js';
import { LINK_INVALID_TEXT, canResetLink, linkResetQuestion } from './link-reset.js';
import { activityNoticeText, activityNotices } from './notify.js';
import { ROSTER_DENIED_WRITE, ROSTER_NICK_DENIED, NICK_OWN_HINT, LEVEL_OWN_HINT, SUSPENDED_TEXT, activeSuspensions, blockingSuspensions, canonicalPhone, capitalizeWords, cleanShortName, displayName, foldText, fullNameBehind, givenName, nickOf, isRosterDenied, personKey, personKeys, sharePersonKey, playersSeenBy, rosterSeenBy, phoneIdentity, playerMatchesPerson, rosterByIdentity, rosterByPhone, rosterForOrganizer, rosterHeldBy, rosterIdForSuspension, searchRoster, suspensionHistoryOf, visibleRosterHits, visibleRosterPhone, withPendingRoster } from './roster.js';
import { ALREADY_IN_MATCH, alreadyInMatch, attachRosterGuest, duplicateText, isDuplicateText, firstDuplicate, guestFormConflict, guestGroupError, guestListedName, guestMatchConflict, guestSuggestionTaken, guestSuggestionTakenLabel, GUEST_FORM_DUP, groupByInviter, inviteBlock, isAutoGuestName, isGuest, normName, placeGroup, resolveFriendNames, rootInviterId, sameDayPromoGuestRenames, sameGuestName, waitWarning } from './guests.js';
import { playAlertCue, similarListedNames, similarPlayerAsk, splitAlertMessage } from './similar-names.js';
import { bothPaidOverlaps, canOfferMerge, duplicateContactPairs, mergeBlockReason, mergePhoneLabel, mergeRosterPlan, overlapAsk, overlapMatches, ownHeldContacts, paymentChoiceLabel } from './merge-roster.js';
import { MAX_NOTES, MAX_NOTE_TEXT, POSITIONS, currentMatches, filterLevelTyping, formatLevel, keptSignupIds, SAME_TIME_TEXT, sameTimeLocks, levelCaretAfterStep, levelStepSide, matchAlreadyPlayed, matchSignupState, monthPlayedStats, noteWhen, parseLevel, pastMatches, playerLinkView, playerRecord, playerStats, rosterDeleteReasons, sortedNotes, splitNear, stepLevel, storedLevel, upcomingMatches } from './profile.js';
import { organizerChoices, sameOrganizer, sameOrganizerIdentity, UNSPECIFIED } from './organizers.js';
import { EDIT_LOCK_TEXT, canEditPlayer, canEditRoster, canEditRosterNick, canWritePlayer } from './edit-lock.js';
import { anotoOrganizer, debtOwedTo, debtOwnerRows, pendingTransferPeople, pendingTransferOwedTo, previousDebtFor, amountOwed, monthLabel, organizerMatchDebt, playerDebt, playerMoneyAll, previousDebtIndex } from './ledger.js';
import { dayMoneyReady } from './roster-load.js';
import { countedForMoney, daySignupSummary, diaDatesForOrganizer, matchOrganizedBy, organizerDayShare, organizerShareByPeriod, periodBuckets, playerOrganizerMonthDetails, playerOrganizerMonths, todayLastEnd, todayStatsReady } from './stats.js';
import { MOVE_LOG_TYPES, canSeeLog, logText, logWhen, weekRange } from './log.js';
import { cleanExpenseDescription, defaultExpenseDate, expenseDateBounds, expenseLeftover, expenseRange, expenseTotal, expensesInRange, leftoverLabel, parseExpenseAmount, spentLabel } from './expenses.js';
import { CREDIT_HISTORY_PAGE, autoCreditPassKey, canOfferCredit, creditAgainstDebts, creditAvailableLine, creditBalance, creditBalances, creditLoadSummary, creditPanelRows, creditReturnPlan, formatCreditHistoryAmount, formatCreditHistoryDate, paidAmountToCredit, retroactiveCreditIds } from './credit.js';
import { openSession, staffUsers } from './auth.js';
import { accessChangeBlock, buildAccess, canAdd, canDelete, canEditAccess, canEditMatch, compensationApplies, importAccess, limitBlock, matchOrganizers, matchStaff, organizersWithPlayers, payeeNames, publicAccess, signupForMatch, signupOptions, signupRoomBlock } from './access.js';
import { hasViewChanged } from './view-diff.js';
import { BAJA_TIERS, bajaPreview, bajaReasonText, behaviorScore, behaviorTimeline, faltaReasonText, formatBehaviorPoints, formatBehaviorScore, formatPointMagnitude, formatSignedPoints, parseBajaPoints, parseBehaviorPoints, removalDeducts, stepPointInput } from './behavior.js';
import { TEXT_SIZES, applyTextSize, readTextSize, saveTextSize, stepTextSize } from './text-size.js';
import { applyTheme, readTheme, saveTheme, watchTheme } from './theme.js';
import { PRICES_DENIED_WRITE, allocateGuestPromo, guestPromoCap, hasSpecialPromo, matchPriceForPlayer, normalizePrices, parsePriceInput, priceOfMatch, playerPromoKey, priceRecord, promoForPlayer, promoRefundAfterFree, promoSettleJoining, promoSettleLeaving, sameDayTitulars, specialPriceOf, splitPaymentAcross } from './prices.js';
import { planRows } from './settle.js';
import { guestLinkBlocked, guestMatchesAllowed } from './guest-block.js';
import { compensationFingerprint, dayCompensation, reconcileTransfers, splitModeOf } from './compensate.js';
import { balanceTeams, bumpGoals, bumpScore, dropPlayerOn, emptyTeams, goaliesLeft, movePlayer, normalizeScore, normalizeTeams, orderTeamsByGoal, teamDragDrop, teamsBalance, teamsMessage } from './teams.js';
import { appInstallUrl, appShareMessage, isPlayerDeepLink, organizerFirstName, organizerMatchesTitle, pendingConfirmLabel, playerLink } from './share.js';
import { isTrialPage } from './trial.js';
import { canConfirmSpot, canMarkHold, occupiesSpot, guestLinkSignupState, isForeignPendingSignup, isHoldPending, isPendingHold, isSelfPending, isSelfWaiting, PENDING_HOLD_LABEL, pendingSelfSignups, selfSignupRows, SHARE_TOKEN_LOAD_ERROR, signupLimitFrom, signupLimitRecord, signedUpWithFieldLabel, signedUpWithLine, SIGNUP_DENIED_TEXT } from './self-signup.js';
import { confirmBannerText, confirmWhatsAppText, groupConfirmWhatsAppText, unseenConfirmations } from './confirm-notice.js';
import { foregroundPushPayload, foregroundPushText, iosPushHint, playerPushAvailable, playerPushDeniedNotice, registerOrganizerPush, registerPlayerPush, showForegroundPush } from './push.js';
import { bindTap, tapChose } from './tap.js';
import { SHORTCUT_DOUBLE_MS, shortcutHash, shortcutMatch } from './shortcut.js';
import { HISTORIC_FROM, INACTIVE_OPTIONS, LEVEL_OPS, LEVEL_SCORES, PERIODS, SORTS, activeFilterCount, lastSignupWithOrganizer, applyRosterFilters, cleanRosterFilters, defaultRosterFilters, periodLabel, periodRange, playedByOrganizerForRoster, playedCountsByRoster, playedLoadRange, sortsByLevel, sortsByPlayed } from './roster-filters.js';
import { buildSanctionPings, canSanctionPlayer, mySanctionPings, pingSanctionText } from './sanction-pings.js';
import { accumulatePickedMonths, canPickStatsMonth, mergeById, monthIsReady, monthRange, shiftMonth, shownStatsMonths, statsRangesFor, yearMonths } from './stats-range.js';
import { DB_GENERIC, WRITE_GENERIC, adminOnlyDetail, connectionBack, storeErrorNotice, writeFailureFor } from './db-notice.js';
import { saveStep, saveStepText, withSaveStep } from './save-step.js';
import { BACKUP_COLLECTIONS, BACKUP_LOADED_OK, COLLECTION_LABELS, backupFilename, backupProgressText, backupSurfaceMessage, clearTrialResume, parseBackup, readTrialResume, resetProgressText, trialBackupResultText, trialResumeId, writeTrialResume } from './backup.js';
import {
  DEFAULT_VENUE_ID, DEFAULT_VENUE_NAME, VENUES_DENIED_WRITE, capacityFor, cleanCourt, courtLabel, courtMark, defaultVenueId, filterHistoryByVenues, footballLabel, footballPhrase, historyVenueOptions, isVenueDenied, matchCapacity, matchVenueId, perTeamOf, perTeamOptions, venueChoices, venueLabel,
} from './venues.js';

/* ───────── utilidades ───────── */
const APP_VERSION = 'f7c-v354';
performance.mark('f7c-boot');
if (typeof window !== 'undefined') window.__f7cMarks = { boot: Math.round(performance.now()) };
function markOnce(name) {
  if (typeof window === 'undefined') return;
  if (!window.__f7cMarks) window.__f7cMarks = {};
  if (window.__f7cMarks[name]) return;
  window.__f7cMarks[name] = Math.round(performance.now());
  try { performance.mark(name); } catch { /* marcas viejas del navegador */ }
}
let driveApiPromise;
function driveApi() {
  if (!driveApiPromise) driveApiPromise = import('./drive.js');
  return driveApiPromise;
}
const goalWrites = new Map();
const goalHolds = new Map();
const scoreWrites = new Map();
const scoreHolds = new Map();
const attendanceHolds = new Map();
let goalTapAt = 0;
function queueGoal(id, delta) {
  const player = app.players.find((item) => item.id === id);
  if (!player) return;
  const next = bumpGoals(player.goals, delta);
  player.goals = next;
  goalHolds.set(id, { goals: next, until: Date.now() + 10000 });
  render();
  const prev = goalWrites.get(id) || Promise.resolve();
  goalWrites.set(id, prev.catch(() => {}).then(() => app.store.adjustGoals(id, delta)));
}
function queueScore(matchId, side, delta) {
  const match = app.matches.find((item) => item.id === matchId);
  if (!match) return;
  const score = bumpScore(match.score, side, delta);
  match.score = score;
  scoreHolds.set(matchId, { score, until: Date.now() + 10000 });
  render();
  const prev = scoreWrites.get(matchId) || Promise.resolve();
  scoreWrites.set(matchId, prev.catch(() => {}).then(() => app.store.adjustScore(matchId, side, delta, app.who)));
}
function bindScoreTap(board, matchId) {
  bindTap(board, '[data-score]', (btn) => {
    goalTapAt = Date.now();
    queueScore(matchId, btn.dataset.score, Number(btn.dataset.delta));
  });
}
function applyGoalHold(players) {
  const now = Date.now();
  return (players || []).map((player) => {
    const hold = goalHolds.get(player.id);
    if (!hold || now > hold.until) {
      goalHolds.delete(player.id);
      return player;
    }
    if (bumpGoals(player.goals, 0) === hold.goals) {
      goalHolds.delete(player.id);
      return player;
    }
    return { ...player, goals: hold.goals };
  });
}
function applyScoreHold(matches) {
  const now = Date.now();
  return (matches || []).map((match) => {
    const hold = scoreHolds.get(match.id);
    if (!hold || now > hold.until) {
      scoreHolds.delete(match.id);
      return match;
    }
    const server = bumpScore(match.score, 'bib', 0);
    if (server.bib === hold.score.bib && server.plain === hold.score.plain) {
      scoreHolds.delete(match.id);
      return match;
    }
    return { ...match, score: hold.score };
  });
}
function applyAttendanceHold(players) {
  const now = Date.now();
  return (players || []).map((player) => {
    const hold = attendanceHolds.get(player.id);
    if (!hold || now > hold.until) {
      attendanceHolds.delete(player.id);
      return player;
    }
    const server = player.confirmed === 'si' ? 'si' : null;
    if (server === hold.confirmed) {
      attendanceHolds.delete(player.id);
      return player;
    }
    return { ...player, confirmed: hold.confirmed, confirmedAt: hold.at || null };
  });
}
const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function phoneHidden(p) {
  return !!(p && !String(p.phone || '').trim() && (p.phonePrivate || p.hasPhone));
}
/** Si el partido no muestra el número pero la ficha de este organizador sí, usa esa. */
function withAgendaPhone(player) {
  if (String(player?.phone || '').trim()) return player;
  const phone = visibleRosterPhone(player, app.roster, actor());
  if (!phone) return player;
  return { ...player, phone, phonePrivate: false, hasPhone: true };
}
function phoneSub(p) {
  const view = withAgendaPhone(p);
  if (view?.phone) return `<span class="phone-line">${esc(displayFromWa(view.phone))}</span>`;
  if (phoneHidden(view)) return `<span class="private-wa">${esc(PRIVATE_WA_TEXT)}</span>`;
  return '<span>Sin número</span>';
}
const WA_SHARE_LABEL = 'Permitir que otros organizadores vean su WhatsApp';
function waShareControl(id, { checked = false, named = false } = {}) {
  const lineId = id === 'phone-share' ? 'phone-share-line' : 'wa-share-line';
  return `<label class="checkline wa-share" id="${lineId}"><input type="checkbox" id="${id}"${named ? ' name="waShare"' : ''}${checked ? ' checked' : ''}><span>${WA_SHARE_LABEL}</span></label>`;
}
function slotSide(p, m, readOnly, payText) {
  const pay = readOnly ? '' : `<button type="button" class="pay-btn ${p.paid === true ? ' on' : ''}" data-pay="${esc(p.id)}" aria-label="Pago de ${esc(p.name)}${payText ? ': ' + esc(payText) : ''}"><span class="pay-mark" aria-hidden="true">$</span></button>`;
  const wa = waButton(p, waMessage(m, p));
  const more = readOnly ? '' : `<button class="more-btn" data-menu="${esc(p.id)}" aria-label="Opciones de ${esc(p.name)}">${ICON.more}</button>`;
  const stack = (wa || pay) ? `<div class="slot-actions">${wa}${pay}</div>` : '';
  if (!stack && !more) return '';
  return `<div class="slot-side">${stack}${more}</div>`;
}
/** v249: el WhatsApp lleva el link de confirmar: al tocarlo, la tarjeta queda a nombre de quien lo mandó. */
function confirmSenderAttr(p, text) {
  return p?.id && String(text || '').includes('confirmar.html') ? ` data-confirm-sender="${esc(p.id)}"` : '';
}
function noteConfirmSender(playerId, token = '') {
  if (!playerId || !app.store?.markConfirmSender) return;
  Promise.resolve(app.store.markConfirmSender(playerId, token)).catch((error) => console.error(error?.code || 'sin-codigo', error));
}
if (typeof document !== 'undefined') {
  document.addEventListener('click', (event) => {
    const link = event.target?.closest?.('[data-confirm-sender]');
    if (link) noteConfirmSender(link.dataset.confirmSender);
  }, true);
}
function waButton(p, text) {
  const view = withAgendaPhone(p);
  if (view?.phone) {
    return `<a class="wa-btn" href="${esc(waHref(view.phone, text || ''))}" target="_blank" rel="noopener" aria-label="WhatsApp a ${esc(view.name)}"${confirmSenderAttr(p, text)}>${ICON.wa}</a>`;
  }
  if (phoneHidden(view)) return `<button type="button" class="wa-btn" disabled aria-label="${esc(PRIVATE_WA_TEXT)}">${ICON.wa}</button>`;
  return '';
}
function rosterIdentity(person) {
  return { phone: person?.phone || '', phoneKey: person?.phoneKey || '', rosterId: person?.id || '', name: person?.name || '' };
}
const CODE_KEY = 'f7c-code';
const ICON = {
  wa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2l-.4-.2z"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  sliders: '<svg class="icon-sliders" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 6h9M18 6h3M3 12h3M12 12h9M3 18h11M20 18h1"/><circle cx="15" cy="6" r="2.4"/><circle cx="9" cy="12" r="2.4"/><circle cx="17" cy="18" r="2.4"/></svg>',
  paste: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="3" width="8" height="4" rx="1"/><path d="M16 5h2a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2"/></svg>',
  share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v14"/></svg>',
  shareNodes: '<svg class="share-nodes" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.1 11.1 15.1 7.2M8.1 12.9 15.1 16.8"/><circle cx="5.6" cy="12" r="2.5"/><circle cx="18.2" cy="5.8" r="2.5"/><circle cx="18.2" cy="18.2" r="2.5"/></svg>',
  copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
  trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>',
  cards: '<svg class="cards-icon" viewBox="0 0 24 24" aria-hidden="true"><rect class="card-back" x="8.2" y="2.6" width="11.2" height="15.4" rx="2" transform="rotate(12 13.8 10.3)"/><rect class="card-front" x="3.2" y="6.2" width="11.2" height="15.4" rx="2" transform="rotate(-8 8.8 13.9)"/></svg>',
  more: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="12" cy="19" r="1.4"/></svg>',
};

const app = {
  store: null,
  matches: [],
  players: [],
  roster: [],
  rosterRedirects: {},
  mergingRosterId: '',
  rosterError: null,
  organizers: [],
  organizersError: null,
  venues: [],
  venuesError: null,
  prices: null,
  pricesError: null,
  credits: [],
  creditsError: null,
  creditsReady: false,
  expenses: [],
  expensesError: null,
  playersReady: false,
  log: [],
  logError: '',
  logRange: null,
  users: [],
  role: '',
  session: null,
  signupDraft: null,
  who: '',
  loaded: false,
  history: [],
  historyFilter: null,
  historyVenues: null,
  historyMeta: null,
  historyError: '',
  historyDebtors: false,
  rosterDebtors: false,
  rosterFilters: defaultRosterFilters(),
  rosterQueryPinned: false,
  rosterPending: null,
  rosterDebtOpen: new Set(),
  oweOpen: new Set(),
  matchMiss: {},
  showLater: false,
  profileMatchId: null,
  profileViaMatchId: null,
  selfSignupError: null,
  confirmSeen: [],
  noticeError: '',
};
window.__app = app; // útil para depurar / tests

function clearWaChoice() {
  try { localStorage.removeItem(WA_CHOICE_KEY); } catch { /* modo privado */ }
}
function clearMineFilter() {
  try {
    localStorage.removeItem('f7c-mine');
    sessionStorage.removeItem('f7c-mine');
  } catch { /* modo privado */ }
}
function waHref(phone, text) {
  return waSendUrl({ phone: phone || '', text: text || '' });
}

/* ───────── toast ───────── */
let toastTimer;
// v256: el aviso largo del admin (paso y documento) dura más; se cierra tocándolo.
const SAVE_STEP_TOAST_MS = 12000;
function toast(msg, ms = 2600, { detail = false } = {}) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  t.classList.toggle('ok', msg === BACKUP_LOADED_OK);
  t.classList.toggle('detail', detail === true);
  clearTimeout(toastTimer);
  toastTimer = 0;
  if (ms > 0) toastTimer = setTimeout(() => { t.hidden = true; t.classList.remove('ok'); }, ms);
}
$('#toast')?.addEventListener('click', () => {
  const t = $('#toast');
  t.hidden = true;
  t.classList.remove('ok');
  clearTimeout(toastTimer);
});
function showError(msg) {
  const b = $('#error-banner'); b.textContent = msg; b.hidden = !msg;
  if (msg !== app.connNotice) app.connNotice = '';
}
function isAdminUser() {
  return app.role === 'admin';
}
// v240 (pedido 5): «Sin conexión, reintentando…» para organizadores; el admin
// ve el detalle. Los dos se borran solos al volver la respuesta del servidor.
function showConnectionNotice(error) {
  const notice = storeErrorNotice(error, { admin: isAdminUser(), rulesMsg: RULES_MSG });
  showError(notice.text);
  app.connNotice = notice.connection ? notice.text : '';
}
function clearConnectionNotice(view) {
  if (!connectionBack({
    shown: !!app.connNotice,
    serverOk: app.store?.serverOk === true,
    fromCache: view?.fromCache === true,
    online: typeof navigator === 'undefined' ? true : navigator.onLine,
  })) return;
  const b = $('#error-banner');
  if (b && b.textContent === app.connNotice) { b.textContent = ''; b.hidden = true; }
  app.connNotice = '';
}
// El aviso de éxito espera a que el servidor confirme. Si Firebase rechaza
// (límite diario o reglas), no se dice que se guardó: el aviso es el error
// y el snapshot devuelve la lista a lo que quedó en el servidor.
const RULES_MSG = 'Firebase rechazó el acceso. Hay que actualizar las reglas de Firestore (publicar firestore.rules).';
function isPermissionDenied(error) {
  const code = error?.code || '';
  return code === 'permission-denied' || code === 'permission_denied';
}
function withWriteTimeout(promise, ms = 20000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(Object.assign(new Error('La base no respondió.'), { code: 'deadline-exceeded' }));
    }, ms);
    Promise.resolve(promise).then(
      (value) => { clearTimeout(timer); resolve(value); },
      (error) => { clearTimeout(timer); reject(error); },
    );
  });
}
// v328: el detalle técnico de la base (código o mensaje de Firebase, «reglas de Firestore») solo lo ve el admin.
// Los mensajes propios de la app (en castellano, sin código de Firebase) siguen igual para todos.
const FIREBASE_ERROR_CODES = new Set(['aborted', 'already-exists', 'cancelled', 'data-loss', 'deadline-exceeded', 'failed-precondition', 'internal', 'invalid-argument', 'not-found', 'out-of-range', 'permission-denied', 'resource-exhausted', 'unauthenticated', 'unavailable', 'unimplemented', 'unknown', 'no-server', 'offline']);
function isDbDetailError(error) {
  const code = String(error?.code || '').replace(/^firestore\//, '').replace(/_/g, '-');
  if (FIREBASE_ERROR_CODES.has(code)) return true;
  if (/^(auth|storage|functions)\//.test(String(error?.code || ''))) return true;
  return /firebase|firestore/i.test(String(error?.message || ''));
}
/** Texto de un guardado que falló: entero para el admin; para el resto, sin código ni mensaje de Firebase. */
function saveErrorText(error, raw, generic = WRITE_GENERIC) {
  if (isAdminUser()) return raw;
  if (isDbDetailError(error)) return writeFailureFor(writeFailureText(error), false);
  if (/firestore|firebase/i.test(String(raw || ''))) return generic;
  return raw;
}
/** Texto de una lectura que falló: entero para el admin; para el resto, el aviso genérico de la base. */
function loadErrorText(error, raw) {
  if (isAdminUser()) return raw;
  if (isDbDetailError(error) || /firestore|firebase/i.test(String(raw || ''))) return DB_GENERIC;
  return raw;
}
function run(p, okMsg, deniedMsg) {
  return withWriteTimeout(p).then((value) => {
    if (okMsg) toast(okMsg);
    return value;
  }).catch((e) => {
    console.error(e?.code || 'sin-codigo', e);
    // v256: qué paso falló y en qué documento. En la consola para todos; en el aviso, solo el admin.
    if (saveStepText(e)) console.error('Guardado: falló ' + saveStepText(e));
    if (e?.code === 'already-in-match') toast(e.message || ALREADY_IN_MATCH);
    else if (e?.code === 'overlap') toast(e.message);
    else if (e?.code === 'suspended') askNotice(e.message || SUSPENDED_TEXT);
    else if (e?.paymentWrite) toast(paymentFailureText(e, e.playerId), 4500);
    else if (deniedMsg && isPermissionDenied(e)) toast(deniedMsg);
    else if (isAdminUser() && saveStepText(e)) toast(withSaveStep(writeFailureFor(writeFailureText(e), true), e), SAVE_STEP_TOAST_MS, { detail: true });
    else toast(writeFailureFor(writeFailureText(e), isAdminUser()), 4500);
  });
}
/** Un Guardar: los pagos y el saldo, y el recuerdo para poder anularlo entero. */
async function applyPaySave(entries, credits) {
  const moves = (Array.isArray(credits) ? credits : [credits]).filter((move) => move && roundMoney(move.delta));
  // v314: si el store sabe guardar todo junto (commitPaySave), el Guardar es atómico.
  if (typeof app.store?.commitPaySave === 'function') return applyPaySaveAtomic(entries, moves);
  const running = new Map();
  const done = [];
  try {
    const firstEntryPlayer = (entries || []).map((entry) => entry?.id ? app.players.find((item) => item.id === entry.id) : null).find(Boolean) || null;
    const payMatch = firstEntryPlayer?.matchId ? knownMatches().find((item) => item.id === firstEntryPlayer.matchId) || null : null;
    for (const move of moves) {
      const reason = move.reason || (move.delta < 0 ? 'Pago de partido con crédito' : 'Sobrante de pago a crédito');
      await app.store.adjustCredit({ ...move, reason, match: move.match ?? payMatch, rosterId: move.rosterId || firstEntryPlayer?.rosterId || '' }, app.who);
      done.push(move);
    }
    for (let entry of entries || []) {
      if (!entry?.id) continue;
      // v299: lo pendiente que ya tenía el jugador (de cualquier organizador) se conserva; solo se suma lo nuevo.
      const stored = app.players.find((item) => item.id === entry.id);
      if (entry.awaitingOnly) {
        await app.store.updatePlayer(entry.id, { awaiting: [...awaitingItems(stored), ...entry.awaitingOnly] });
        continue;
      }
      if (entry.input && Array.isArray(entry.input.awaiting)) {
        entry = { ...entry, input: { ...entry.input, awaiting: [...awaitingItems(stored), ...entry.input.awaiting] } };
      }
      let state = running.get(entry.id);
      if (!state) {
        const player = app.players.find((item) => item.id === entry.id) || { id: entry.id };
        state = { player: { ...player }, before: payBatchSnapshot(player) };
        running.set(entry.id, state);
      }
      await app.store.setPayment(entry.id, entry.input, app.who);
      const rec = paymentRecord(entry.input, app.who);
      if (rec.ok) {
        state.player = { ...state.player, ...rec.patch, id: entry.id };
        state.after = payBatchSnapshot(state.player);
      }
    }
    const payments = [...running.values()].filter((state) => state.after).map((state) => ({
      playerId: state.before.playerId || state.player.id,
      before: state.before,
      after: state.after,
    }));
    if (payments.length && app.store.savePayBatch) await app.store.savePayBatch({ payments, credits: moves });
  } catch (error) {
    for (const move of done) await app.store.adjustCredit({ ...move, delta: roundMoney(-move.delta), reason: 'Reversa por error al guardar' }, app.who);
    throw error;
  }
}

/**
 * v314: mismo Guardar que antes, pero saldos, pagos, pendientes y payBatches se calculan primero
 * y se escriben en un solo lote (commitPaySave). Si falla, no queda nada escrito ni hace falta reversa.
 */
async function applyPaySaveAtomic(entries, moves) {
  const firstEntryPlayer = (entries || []).map((entry) => entry?.id ? app.players.find((item) => item.id === entry.id) : null).find(Boolean) || null;
  const payMatch = firstEntryPlayer?.matchId ? knownMatches().find((item) => item.id === firstEntryPlayer.matchId) || null : null;
  const creditMoves = moves.map((move) => ({
    ...move,
    reason: move.reason || (move.delta < 0 ? 'Pago de partido con crédito' : 'Sobrante de pago a crédito'),
    match: move.match ?? payMatch,
    rosterId: move.rosterId || firstEntryPlayer?.rosterId || '',
  }));
  const writes = [];
  const running = new Map();
  // Lo pendiente acumulado por jugador dentro de este Guardar (antes se releía después de cada escritura).
  const awaitingNow = new Map();
  const currentAwaiting = (id) => (awaitingNow.has(id) ? awaitingNow.get(id) : awaitingItems(app.players.find((item) => item.id === id)));
  for (let entry of entries || []) {
    if (!entry?.id) continue;
    const storedAwaiting = currentAwaiting(entry.id);
    if (entry.awaitingOnly) {
      const next = [...storedAwaiting, ...entry.awaitingOnly];
      awaitingNow.set(entry.id, next);
      writes.push({ id: entry.id, kind: 'awaiting', awaiting: next });
      continue;
    }
    if (entry.input && Array.isArray(entry.input.awaiting)) {
      entry = { ...entry, input: { ...entry.input, awaiting: [...storedAwaiting, ...entry.input.awaiting] } };
    }
    let state = running.get(entry.id);
    if (!state) {
      const player = app.players.find((item) => item.id === entry.id) || { id: entry.id };
      state = { player: { ...player }, before: payBatchSnapshot(player) };
      running.set(entry.id, state);
    }
    writes.push({ id: entry.id, kind: 'payment', input: entry.input });
    const rec = paymentRecord(entry.input, app.who);
    if (rec.ok) {
      state.player = { ...state.player, ...rec.patch, id: entry.id };
      state.after = payBatchSnapshot(state.player);
      if ('awaiting' in rec.patch) awaitingNow.set(entry.id, awaitingItems(state.player));
    }
  }
  const payments = [...running.values()].filter((state) => state.after).map((state) => ({
    playerId: state.before.playerId || state.player.id,
    before: state.before,
    after: state.after,
  }));
  const batch = payments.length && app.store.savePayBatch ? { payments, credits: moves } : null;
  await app.store.commitPaySave({ moves: creditMoves, writes, batch, who: app.who });
}

function savePayments(entries, okMsg) {
  return run(applyPaySave(entries, []), okMsg);
}

/** Cada delta suma al saldo (negativo lo gasta). Si el pago falla, el saldo vuelve. */
function savePaymentsSpendingCredit(entries, okMsg, creditMove) {
  return run(applyPaySave(entries, creditMove), okMsg);
}

/** uid y nombre canónico. «Gus» es Gustavo si ese es el nombre de la cuenta. */
function collectorIdentity(name) {
  const me = actor();
  const raw = String(name || '').trim();
  const people = [];
  for (const user of staffUsers(app.users)) {
    const uid = String(user?.uid || '').trim();
    const full = String(user?.name || '').trim();
    if (!uid || !full || people.some((item) => item.uid === uid)) continue;
    people.push({ uid, name: full });
  }
  if (me.uid && !people.some((item) => item.uid === me.uid) && me.name) people.unshift({ uid: me.uid, name: me.name });
  if (!raw) return { uid: me.uid || '', name: me.name || '' };
  if (sameOrganizerIdentity(raw, me) && me.uid) return { uid: me.uid, name: me.name || raw };
  const found = people.find((item) => sameOrganizerIdentity(item, raw));
  if (found) return { uid: found.uid, name: found.name };
  return { uid: '', name: raw };
}

/**
 * v300e: con quién queda el saldo a favor de un sobrante. Siempre con el organizador que anotó al jugador
 * («Se anotó con»; si falta, «Agregó»; Autoservicio sin organizador, el dueño del enlace; si ninguno lo dice, quien está
 * logueado), sin importar quién cobró (Efectivo / Transferencia) ni quién carga el cobro.
 */
function creditRecipient(player, match = null) {
  const owner = anotoOrganizer(player, match || knownMatches().find((item) => item.id === player?.matchId) || null);
  if (owner.uid) {
    const user = staffUsers(app.users).find((item) => String(item?.uid || '') === owner.uid);
    if (user?.name) return { uid: owner.uid, name: String(user.name) };
    if (owner.name) {
      const byName = collectorIdentity(owner.name);
      return { uid: owner.uid, name: byName.name || owner.name };
    }
    const me = actor();
    return { uid: owner.uid, name: owner.uid === me.uid ? me.name : '' };
  }
  if (owner.name) return collectorIdentity(owner.name);
  return collectorIdentity('');
}

function organizerUidByName(name) {
  return collectorIdentity(name).uid;
}

function mergeCreditMoves(moves) {
  const by = new Map();
  for (const move of moves || []) {
    const delta = roundMoney(move?.delta || 0);
    if (!move?.organizerUid || !delta) continue;
    const prev = by.get(move.organizerUid);
    if (prev) prev.delta = roundMoney(prev.delta + delta);
    else by.set(move.organizerUid, { ...move, delta });
  }
  return [...by.values()];
}

/** Si un invitado pagó por el anfitrión, el saldo es de quien pagó: el anfitrión. */
function promoPayer(player) {
  const hostId = String(player?.invitedBy || '').trim();
  if (!hostId) return player;
  return app.players.find((item) => item.id === hostId) || player;
}

function creditOrganizerOf(player) {
  const uid = String(player?.signedUpWith || '').trim();
  const name = String(player?.signedUpWithName || player?.addedBy || '').trim();
  if (uid) return { uid, name: name || actor().name };
  if (!name) return null;
  if (sameOrganizerIdentity(name, actor()) && actor().uid) return { uid: actor().uid, name: actor().name };
  const found = organizerUidByName(name);
  return found ? { uid: found, name } : null;
}
/** Si la promo bajó el precio, devuelve al saldo la parte de más del crédito automático. */
async function releaseAutoCreditExcess(playerId) {
  const player = app.players.find((item) => item.id === playerId);
  if (!player || player.autoCredit !== true || player.waiting === true || isFreePlay(player)) return 0;
  const matches = knownMatches();
  const match = matches.find((item) => item.id === player.matchId);
  if (!match || match.cancelled === true || matchAlreadyPlayed(match)) return 0;
  const promo = promoForPlayer({ player, players: app.players, roster: app.roster, matches, prices: livePrices() });
  if (!promo) return 0;
  const prev = paymentParts(player);
  const excess = autoCreditExcess({ received: prev.received, fromCredit: prev.credit, auto: true, share: promo.share });
  if (!(excess > 0)) return 0;
  const org = creditOrganizerOf(player);
  const key = personKey(player, app.players);
  if (!org?.uid || !key) return 0;
  const nextCredit = roundMoney(prev.credit - excess);
  const move = { personKey: key, organizerUid: org.uid, organizerName: org.name, name: player.name, rosterId: player.rosterId || '', delta: excess, reason: 'Ajuste por promo (devolución de crédito)', match };
  await saveStep('', 'credits', () => app.store.adjustCredit(move, app.who));
  try {
    await saveStep('', `players/${player.id}`, () => app.store.setPayment(player.id, {
      paid: true,
      split: true,
      freePlay: false,
      cash: prev.cash,
      transfer: prev.transfer,
      pendingTransfer: prev.pending,
      fromCredit: nextCredit,
      cashTo: prev.cash > 0 ? player.cashTo : null,
      transferTo: prev.transfer > 0 ? player.transferTo : null,
      pendingTo: prev.pending > 0 ? player.pendingTo : null,
      creditTo: nextCredit > 0 ? org.name : null,
      autoCredit: nextCredit > 0,
      transferParts: player.transferParts || null,
    }, app.who));
  } catch (error) {
    await app.store.adjustCredit({ ...move, delta: -excess, reason: 'Reversa por error al guardar' }, app.who);
    throw error;
  }
  return excess;
}
/** Cubre con saldo hasta lo que debe, o hasta cap si se pasó. */
async function chargeAutoCredit(playerId, cap) {
  const player = app.players.find((item) => item.id === playerId);
  if (!player || player.waiting === true || isFreePlay(player)) return 0;
  const match = knownMatches().find((item) => item.id === player.matchId);
  if (!match || match.cancelled === true || matchAlreadyPlayed(match)) return 0;
  let owed = amountOwed(player, { players: app.players, roster: app.roster, matches: knownMatches(), prices: livePrices(), ...rosterGate() });
  if (cap != null) owed = Math.min(owed, roundMoney(cap));
  const org = creditOrganizerOf(player);
  const key = personKey(player, app.players);
  if (!org?.uid || !key) return 0;
  const take = autoCreditTake(owed, creditBalance(app.credits, key, org.uid));
  if (!(take.pay > 0)) return 0;
  const prev = paymentParts(player);
  const move = { personKey: key, organizerUid: org.uid, organizerName: org.name, name: player.name, rosterId: player.rosterId || '', delta: -take.pay, reason: 'Pago de partido con crédito', match };
  await saveStep('', 'credits', () => app.store.adjustCredit(move, app.who));
  try {
    await saveStep('', `players/${player.id}`, () => app.store.setPayment(player.id, {
      paid: true,
      split: true,
      freePlay: false,
      cash: prev.cash,
      transfer: prev.transfer,
      pendingTransfer: prev.pending,
      fromCredit: roundMoney(prev.credit + take.pay),
      cashTo: prev.cash > 0 ? player.cashTo : null,
      transferTo: prev.transfer > 0 ? player.transferTo : null,
      pendingTo: prev.pending > 0 ? player.pendingTo : null,
      creditTo: org.name,
      autoCredit: true,
      transferParts: player.transferParts || null,
    }, app.who));
  } catch (error) {
    await app.store.adjustCredit({ ...move, delta: take.pay, reason: 'Reversa por error al guardar' }, app.who);
    throw error;
  }
  return take.pay;
}
/**
 * Si hay saldo con quien se anotó, cubre el precio de este partido.
 * Si ese día ya hay promo, primero baja los créditos automáticos al parte
 * de la promo (lo que sobra vuelve al saldo) y después paga del más temprano al más tarde.
 */
async function applyAutoCredit(playerId) {
  const player = app.players.find((item) => item.id === playerId);
  if (!player || player.waiting === true || isFreePlay(player)) return 0;
  const match = knownMatches().find((item) => item.id === player.matchId);
  if (!match || match.cancelled === true || matchAlreadyPlayed(match)) return 0;
  const rows = sameDayTitulars({ player, players: app.players, roster: app.roster, matches: knownMatches() });
  if (rows.length >= 2) {
    for (const row of rows) await releaseAutoCreditExcess(row.player.id);
  }
  const ids = rows.length >= 2 ? rows.map((row) => row.player.id) : [playerId];
  let total = 0;
  for (const id of ids) total += await chargeAutoCredit(id);
  return total;
}
/**
 * Al salir de la promo, el que queda vuelve al precio suelto (Ajustes si queda uno,
 * la promo nueva si quedan dos o más). La diferencia sale del saldo; si no alcanza, queda deuda.
 */
async function retargetPromoAfterExit(person) {
  if (!person?.matchDate) return;
  const key = playerPromoKey(person, app.players, app.roster);
  if (!key) return;
  const mates = [];
  for (const item of app.players) {
    if (item.waiting === true || isFreePlay(item)) continue;
    if (playerPromoKey(item, app.players, app.roster) !== key) continue;
    const match = knownMatches().find((row) => row.id === item.matchId);
    if (!match || match.cancelled === true || match.date !== person.matchDate || matchAlreadyPlayed(match)) continue;
    mates.push({ item, match });
  }
  mates.sort((a, b) => String(a.match.time || '').localeCompare(String(b.match.time || '')) || String(a.item.id).localeCompare(String(b.item.id)));
  if (mates.length >= 2) {
    await applyAutoCredit(mates[0].item.id);
    return;
  }
  if (mates.length !== 1) return;
  const target = normalizePrices(livePrices()).matchPrice;
  const gap = roundMoney(target - paymentParts(mates[0].item).received);
  if (gap > 0) await chargeAutoCredit(mates[0].item.id, gap);
}
/** Devuelve al saldo solo lo que se había descontado solo. */
async function refundAutoCredit(player) {
  if (!player || player.autoCredit !== true) return 0;
  const amount = paymentParts(player).credit;
  if (!(amount > 0)) return 0;
  const org = creditOrganizerOf(player);
  const key = personKey(player, app.players);
  if (!org?.uid || !key) return 0;
  const prev = paymentParts(player);
  const kept = roundMoney(prev.cash + prev.transfer + prev.pending);
  const refundMatch = player?.matchId ? knownMatches().find((item) => item.id === player.matchId) || null : null;
  await app.store.adjustCredit({
    personKey: key, organizerUid: org.uid, organizerName: org.name, name: player.name, rosterId: player.rosterId || '', delta: amount, reason: 'Devolución de crédito automático (baja)', match: refundMatch,
  }, app.who);
  await app.store.setPayment(player.id, kept > 0 ? {
    paid: true,
    split: true,
    freePlay: false,
    cash: prev.cash,
    transfer: prev.transfer,
    pendingTransfer: prev.pending,
    fromCredit: 0,
    cashTo: prev.cash > 0 ? player.cashTo : null,
    transferTo: prev.transfer > 0 ? player.transferTo : null,
    pendingTo: prev.pending > 0 ? player.pendingTo : null,
    creditTo: null,
    autoCredit: false,
    transferParts: player.transferParts || null,
  } : { paid: false, split: true, autoCredit: false }, app.who);
  return amount;
}

const AUTO_CREDIT_PASS_WAIT = 500;
let autoCreditPassTimer = 0;
let autoCreditPassRunning = false;
let autoCreditPassAttempts = 0;

function autoCreditPassDone(uid) {
  const key = autoCreditPassKey(uid);
  if (!key) return true;
  try { return localStorage.getItem(key) === '1'; }
  catch { return true; }
}

function markAutoCreditPass(uid) {
  const key = autoCreditPassKey(uid);
  if (!key) return;
  try { localStorage.setItem(key, '1'); }
  catch { /* el próximo arranque lo reintenta */ }
}

/** Una vez que el saldo y los jugadores ya se leyeron, espera un instante y aplica. */
function scheduleRetroactiveAutoCredit() {
  // El pase de crédito al abrir recorría deudas viejas y escribía una por jugador.
  return;
  const uid = actor().uid;
  if (!uid || autoCreditPassTimer || autoCreditPassRunning || autoCreditPassDone(uid)) return;
  if (app.fromCache || app.creditsError || app.creditsReady !== true || app.playersReady !== true) return;
  autoCreditPassTimer = setTimeout(() => { runRetroactiveAutoCredit(); }, AUTO_CREDIT_PASS_WAIT);
}

async function runRetroactiveAutoCredit() {
  autoCreditPassTimer = 0;
  const uid = actor().uid;
  if (!uid || autoCreditPassRunning || autoCreditPassDone(uid)) return;
  if (app.fromCache || app.creditsError || app.creditsReady !== true || app.playersReady !== true) {
    scheduleRetroactiveAutoCredit();
    sgSyncGroups();
    return;
  }
  autoCreditPassRunning = true;
  let failed = false;
  try {
    const ids = retroactiveCreditIds({
      players: app.players, roster: app.roster,
      matches: knownMatches(),
      prices: livePrices(),
      organizerUid: uid,
      organizerOf: (player) => creditOrganizerOf(player)?.uid || '',
    });
    for (const id of ids) {
      try { await applyAutoCredit(id); }
      catch (error) {
        failed = true;
        console.warn(error);
      }
    }
    if (!failed && actor().uid === uid && app.fromCache !== true && app.creditsReady === true) markAutoCreditPass(uid);
  } catch (error) {
    failed = true;
    console.warn(error);
  } finally {
    autoCreditPassRunning = false;
  }
  if (failed) {
    autoCreditPassAttempts += 1;
    if (autoCreditPassAttempts < 3 && !autoCreditPassDone(uid)) {
      autoCreditPassTimer = setTimeout(() => { runRetroactiveAutoCredit(); }, 1500);
    }
  }
}

/**
 * v300f: la clave de saldo de la persona con un organizador. La de la fila (personKey), salvo que el saldo con ese
 * organizador esté guardado bajo otra clave de la misma persona (teléfono o ficha): entonces esa, para no partirlo.
 */
function creditKeyFor(player, uid) {
  const own = personKey(player, app.players);
  if (!player || !uid) return own;
  if (creditBalance(app.credits, own, uid) > 0) return own;
  for (const key of personKeys(player, app.players, app.roster)) {
    if (creditBalance(app.credits, key, uid) > 0) return key;
  }
  return own;
}

function creditMoveFor(player, delta) {
  const me = actor();
  return {
    personKey: creditKeyFor(player, me.uid),
    organizerUid: me.uid,
    organizerName: me.name,
    name: player.name || '',
    delta: roundMoney(delta),
  };
}

function creditDelta(people, entries) {
  const oldCredit = roundMoney((people || []).reduce((sum, person) => sum + paymentParts(person).credit, 0));
  const freshCredit = roundMoney((entries || []).reduce((sum, entry) => sum + (Number(entry.input?.fromCredit) || 0), 0));
  return roundMoney(oldCredit - freshCredit);
}

/* ───────── datos derivados ───────── */
const actor = () => ({ uid: app.session?.user?.uid || '', name: app.who || '' });
const shownName = (player) => displayName(player, app.roster);
/** Nombre crudo de la fila y nombre base de la ficha, para el aviso de v287. */
function storedPlayerNames(player) {
  const names = [];
  const raw = String(player?.docName || '').trim();
  const current = String(player?.name || '').trim();
  if (raw) names.push(raw);
  if (current) names.push(current);
  const id = String(player?.rosterId || '').trim();
  const person = id ? (app.roster || []).find((item) => item.id === id) : null;
  if (person) {
    const base = String(('baseName' in person ? person.baseName : person.name) || '').trim();
    if (base) names.push(base);
  }
  return names;
}
function suspensionRosterId(source) {
  if (!source) return '';
  if (source.matchId || source.rosterId) return rosterIdForSuspension(app.roster, source);
  if (source.id && app.roster?.some((row) => row.id === source.id)) return source.id;
  return rosterIdForSuspension(app.roster, source);
}
function playerBlockedOn(match, source) {
  return blockingSuspensions(app.suspensions, match, suspensionRosterId(source)).length > 0;
}
function suspendedClass(source) {
  // v245: en rojo y con «(suspendido)» en toda la app (Equipos y Estadísticas
  // incluidos), lo haya suspendido quien sea. Anotarlo sigue bloqueado solo en
  // los partidos de quien lo suspendió (blockingSuspensions).
  const rosterId = suspensionRosterId(source);
  if (!rosterId) return '';
  return activeSuspensions(app.suspensions, rosterId).length ? ' suspended' : '';
}
/** v245: el nombre de un jugador de un partido, con la marca si está suspendido. */
function playerNameHtml(player, name) {
  return `<span class="${suspendedClass(player).trim()}">${suspendedName(player, name)}</span>`;
}
function suspendedName(source, name) {
  if (!suspendedClass(source)) return esc(name);
  return `${esc(name)} <span class="suspended-tag">(suspendido)</span>`;
}
function fichaSuspended(source) {
  const rosterId = suspensionRosterId(source);
  if (rosterId && activeSuspensions(app.suspensions, rosterId).length) return ' suspended';
  return '';
}
function fichaName(source, name) {
  if (!fichaSuspended(source)) return esc(name);
  return `${esc(name)} <span class="suspended-tag">(suspendido)</span>`;
}
function blockedByText(match, source) {
  const rows = blockingSuspensions(app.suspensions, match, suspensionRosterId(source));
  const names = [];
  for (const row of rows) {
    const label = row.ownerUid === actor().uid ? 'vos' : organizerLabel(row.ownerUid);
    if (!names.includes(label)) names.push(label);
  }
  if (!names.length) return '';
  if (names.length === 1 && names[0] === 'vos') return 'Suspendido por vos.';
  const who = names.map((name) => (name === 'vos' ? 'vos' : name)).join(' y por ');
  return `El jugador fue suspendido por ${who}.`;
}
function organizerLabel(uid) {
  const user = (app.users || []).find((item) => item.uid === uid);
  return user?.name || 'otro organizador';
}
function heldCard(source) {
  const mine = rosterForOrganizer(app.roster, actor());
  const listed = String(source?.rosterId || '').trim();
  if (listed) {
    const row = mine.find((item) => item.id === listed);
    if (row) return row;
  }
  const key = phoneIdentity(source);
  if (!key) return null;
  return mine.find((item) => phoneIdentity(item) === key) || null;
}
/** Nombre en la fila del partido: solo el apodo; sin apodo, el nombre completo. El nombre completo va en el menú. */
function nameRow(p) {
  return `<div class="name-row"><div class="name${suspendedClass(p)}">${suspendedName(p, listedName(p))}</div>${levelBadge(p)}</div>`;
}
/** actor() con el rol, para lo que el admin puede aunque no sea el creador. */
const actorWithRole = () => ({ ...actor(), role: app.role || '' });
/**
 * Guarda el apodo de un jugador del partido. Si hay ficha, va a la ficha
 * (names.{uid} si es ajena, o shortName si es propia) y se copia solo a
 * las filas que este organizador puede editar. No se escribe en la fila
 * que anotó otro.
 */
async function saveNick(p, nick, rosterId) {
  const person = rosterId ? app.roster.find((item) => item.id === rosterId) : null;
  if (person && canEditRosterNick(person, actorWithRole())) {
    if (nick !== cleanShortName(person.shortName)) await app.store.setRosterNick(person.id, nick);
    // El apodo propio vive en la ficha. No se escribe en la fila que anotó otro organizador.
    if (!canEditPlayer(p, actor())) return;
    const fresh = app.players.find((item) => item.id === p.id) || p;
    const docShort = 'docShortName' in fresh ? fresh.docShortName : fresh.shortName;
    if (cleanShortName(docShort) !== nick) await app.store.setPlayerShortName(p.id, nick);
    return;
  }
  await app.store.setPlayerShortName(p.id, nick);
}
function nickHintHtml(person, actor, hintId) {
  const hint = `<div class="small muted"${hintId ? ` id="${hintId}"` : ''}>${NICK_HINT}</div>`;
  if (person && !canEditRoster(person, actor || actorWithRole())) {
    return `${hint}<div class="small muted" id="nick-own-hint">${esc(NICK_OWN_HINT)}</div>`;
  }
  return hint;
}
function nickField(p) {
  const value = nickOf(p, app.roster);
  const person = p?.rosterId ? (app.roster || []).find((item) => item.id === p.rosterId) : null;
  return `<label class="field"><span>Nombre corto (o apodo)</span><input id="player-nick" name="shortName" maxlength="40" autocomplete="off" autocapitalize="words" data-cap-words="1" placeholder="Ej: Vini" value="${esc(value)}">
        ${nickHintHtml(person, actorWithRole(), 'pf-nick')}</label>`;
}
// v298c: el límite cuenta por «Se anotó con». Para abrir el alta alcanza con que algún organizador del partido
// tenga lugar (se elige en «Se anotó con»); el chequeo exacto se hace al guardar con el organizador elegido.
const addBlock = (m) => {
  const who = actor();
  if (!canAdd(m, who.uid)) return 'Este partido es de solo lectura.';
  return signupRoomBlock(m, app.players.filter((p) => p.matchId === m.id), staffUsers(app.users), who);
};
// Los flujos que no eligen «Se anotó con» anotan con quien está logueado: cuenta su propio límite.
const addBlockSelf = (m) => {
  const who = actor();
  if (!canAdd(m, who.uid)) return 'Este partido es de solo lectura.';
  return limitBlock(m, app.players.filter((p) => p.matchId === m.id), who, 1, who);
};
// El organizador de «Se anotó con» que va a tener el alta: el elegido en el formulario, o quien anota.
const signupOwner = (signup) => (signup?.signedUpWith
  ? { uid: signup.signedUpWith, name: signup.signedUpWithName || '' }
  : actor());
// Pasar un jugador a otro organizador en «Se anotó con» suma uno a su límite.
const signupMoveBlock = (m, p, signup) => {
  if (!m || !signup?.signedUpWith) return '';
  if (signup.signedUpWith === String(p?.signedUpWith || p?.addedByUid || '')) return '';
  return limitBlock(m, app.players.filter((item) => item.matchId === m.id), signupOwner(signup), 1, actor());
};
const isWaiting = (p) => p.waiting === true;
const isNoPlay = (p) => p?.noPlay === true;
const playersOf = (matchId) => {
  const all = app.players.filter((p) => p.matchId === matchId && !isNoPlay(p));
  return groupByInviter(rosterSplit(all).main, all);
};
const noPlayOf = (matchId) => app.players.filter((p) => p.matchId === matchId && isNoPlay(p)).sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'es') || String(a.id).localeCompare(String(b.id)));
const waitingOf = (matchId) => sortWaiting(app.players.filter((p) => p.matchId === matchId && isWaiting(p)));
const matchById = (id) => app.matches.find((m) => m.id === id);
const fmtWhen = (m) => `${capitalize(labelDate(m.date))} · ${m.time || '--:--'} hs`;
function payOrganizerNames(extra = []) {
  return organizerChoices(app.organizers, { unreadable: !!app.organizersError, extra });
}
function loggedInStaffName() {
  const user = app.session?.user;
  const staff = staffUsers(app.users);
  const byUid = user?.uid ? staff.find((item) => item.uid === user.uid) : null;
  if (byUid?.name) return String(byUid.name).trim();
  const email = String(user?.email || '').trim().toLowerCase();
  const byEmail = email ? staff.find((item) => String(item.email || '').trim().toLowerCase() === email) : null;
  if (byEmail?.name) return String(byEmail.name).trim();
  return String(user?.name || app.who || '').trim();
}
function payStaffNames(match, extra = []) {
  const staff = staffUsers(app.users);
  const names = payeeNames(match, staff, extra);
  if (names.length) return names;
  if (!staff.length && matchStaff(match, [{ uid: 'otro', name: 'Otro' }]).length) return payOrganizerNames(extra);
  const mine = loggedInStaffName();
  if (!mine) return [];
  const withMe = payeeNames(match, [{ uid: actor().uid, name: mine }], extra);
  return withMe.length ? withMe : [mine];
}
function livePrices() {
  return normalizePrices(app.prices);
}
function addedTag(player) {
  // v298: «Agregó:» neutro; solo el nombre del organizador en su color.
  return `<span class="added-line"><span class="tag org-tag">Agregó: ${player.addedBy ? orgNameHtml(player.addedBy, player.addedByUid) : '?'}</span></span>`;
}
function signupStaffOptions(player, match) {
  const staff = staffUsers(app.users);
  const me = actor();
  const savedUid = String(player?.signedUpWith || '').trim();
  const savedName = String(player?.signedUpWithName || '').trim();
  const extra = savedUid ? { uid: savedUid, name: savedName || 'Organizador' } : null;
  let options = match
    ? signupOptions(match, staff, extra)
    : staff.map((user) => ({ uid: user.uid, name: user.name }));
  if (me?.uid && (!match || canAdd(match, me.uid)) && !options.some((item) => item.uid === me.uid)) {
    options.unshift({ uid: me.uid, name: me.name || 'Yo' });
  }
  if (extra?.uid && !options.some((item) => item.uid === extra.uid)) options.push(extra);
  if (!options.length && me?.uid) options = [{ uid: me.uid, name: me.name || 'Yo' }];
  const selected = (savedUid && options.some((item) => item.uid === savedUid))
    ? savedUid
    : (options.some((item) => item.uid === me?.uid) ? me.uid : (options[0]?.uid || ''));
  return { options, selected };
}
function signupFields(player, match) {
  const { options, selected } = signupStaffOptions(player, match);
  if (!options.length) return '';
  return `<label class="field"><span>${esc(signedUpWithFieldLabel(player))}</span><select name="signedUpWith" id="signed-up-with">${options.map((item) => `<option value="${esc(item.uid)}"${item.uid === selected ? ' selected' : ''}>${esc(item.name)}</option>`).join('')}</select></label>`;
}
function readSignup(root) {
  const sel = root?.matches?.('[name=signedUpWith]') ? root : root?.querySelector?.('[name=signedUpWith]');
  if (!sel) return {};
  const uid = String(sel.value || '').trim().slice(0, 128);
  const name = String(sel.selectedOptions?.[0]?.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  if (!uid || !name) return {};
  return { signedUpWith: uid, signedUpWithName: name };
}
function signedUpTag(player) {
  const line = signedUpWithLine(player);
  if (!line) return '';
  // v298: «Se anotó con:» neutro; solo el nombre del organizador en su color.
  return `<span class="tag org-tag">${orgTextHtml(line, [{ name: player.signedUpWithName, uid: player.signedUpWith }])}</span>`;
}
function playerIndex(matchId) {
  const mates = app.players.filter((item) => !matchId || item.matchId === matchId);
  return new Map(mates.map((item) => [item.id, item]));
}
function directHostName(player) {
  if (!isGuest(player)) return '';
  const host = app.players.find((item) => item.id === player.invitedBy);
  return host?.name || player.invitedByName || '';
}
function friendHostName(player) {
  if (!isGuest(player)) return '';
  const byId = playerIndex(player.matchId);
  const rootId = rootInviterId(player, byId);
  if (rootId) return byId.get(rootId)?.name || directHostName(player);
  return directHostName(player);
}
/** El nombre que se ve del anfitrión (apodo o Nombre), no el guardado en crudo. */
function friendHostLabel(player) {
  if (!isGuest(player)) return '';
  const byId = playerIndex(player.matchId);
  const rootId = rootInviterId(player, byId);
  const host = (rootId && byId.get(rootId)) || app.players.find((item) => item.id === player.invitedBy);
  if (host) return shownName(host);
  return String(player.invitedByName || '').trim();
}
/**
 * v267: en la lista del partido, Equipos y el texto copiado, el invitado
 * lleva «(Inv. de X)». No se escribe en la ficha ni en el partido.
 */
function listedName(player) {
  const base = shownName(player);
  if (!isGuest(player)) return base;
  return guestListedName(base, friendHostLabel(player), { storedName: player?.name || '' });
}
function friendTag(player) {
  if (!player?.invitedBy) return '';
  // El anfitrión ya va en el título («Juan (Inv. de X)» o «Invitado 1 (X)»).
  if (listedName(player) !== shownName(player)) return '';
  if (isAutoGuestName(shownName(player)) && /\s\(.+\)$/.test(shownName(player))) return '';
  const name = friendHostLabel(player);
  return `<span class="tag friend-tag">${esc(name ? `invitado de ${name}` : 'invitado')}</span>`;
}
function friendSuffix(player) {
  const name = friendHostLabel(player);
  if (!name) return '';
  const full = listedName(player);
  if (full.endsWith(` (Inv. de ${name})`) || full !== shownName(player)) return '';
  if (isAutoGuestName(full) && /\s\(.+\)$/.test(full)) return '';
  return ` (Inv. de ${name})`;
}
// v324: Ajustes › «Mostrar nivel de juego» (local, por dispositivo). Por defecto tildado.
const SHOW_LEVEL_KEY = 'f7c-show-level';
function readShowLevel(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(SHOW_LEVEL_KEY);
    return !(raw === '0' || raw === 'false');
  } catch { return true; }
}
function saveShowLevel(on, storage = globalThis.localStorage) {
  try { storage?.setItem(SHOW_LEVEL_KEY, on ? '1' : '0'); } catch { /* modo privado */ }
}
function levelBadge(player) {
  if (!readShowLevel()) return '';
  const id = String(player?.rosterId || '');
  if (!id) return '';
  const person = app.roster.find((item) => item.id === id);
  const level = storedLevel(person?.level);
  if (level == null) return '';
  return `<span class="level-badge">${esc(formatLevel(level))}</span>`;
}
function inviteClass(player) {
  if (!player?.id) return '';
  const mates = app.players.filter((item) => item.matchId === player.matchId);
  const byId = new Map(mates.map((item) => [item.id, item]));
  const root = rootInviterId(player, byId);
  const hostsSomeone = mates.some((item) => rootInviterId(item, byId) === player.id);
  const hostId = root || (hostsSomeone ? String(player.id) : (isGuest(player) ? String(player.invitedBy) : ''));
  if (!hostId) return '';
  let hash = 0;
  for (let i = 0; i < hostId.length; i++) hash = (hash * 33 + hostId.charCodeAt(i)) >>> 0;
  return ` invite-${hash % 6}${isGuest(player) ? ' guest-row' : ' host-row'}`;
}
/** v296: color de cada organizador (uid → clave). El admin, celeste; los demás, por orden de alta. */
function orgColors() {
  return orgColorMap(app.users, app.orgColorsSaved);
}
/**
 * v297: la app del admin guarda sola el color de quien todavía no tiene (organizador nuevo o viejo sin color).
 * Solo con la lista de organizadores y settings/colors ya leídos (si la lectura falló, no se pisa nada).
 */
function ensureOrgColorsSaved() {
  if (app.role !== 'admin' || !app.store?.setOrgColors || app.orgColorSaving) return;
  const saved = app.orgColorsSaved;
  if (!saved || saved.failed === true || app.session?.usersReady === false) return;
  if (!missingOrgColors(app.users, saved).length) return;
  const record = orgColorRecord(orgColors(), app.users);
  app.orgColorSaving = true;
  Promise.resolve(app.store.setOrgColors(record)).then((done) => {
    app.orgColorsSaved = done || record;
  }).catch((error) => {
    console.warn('colores', error?.code || error);
  }).finally(() => { app.orgColorSaving = false; });
}
/** v297: el color de un organizador en su tarjeta (Organizadores). Solo el admin llega acá. */
function orgColorPickerHtml(user, colors) {
  const uid = String(user.uid || '');
  const current = colors[uid] || '';
  const keys = [...ORG_COLORS.map((item) => item.key)];
  if (current && !keys.includes(current)) keys.push(current);
  const label = (key) => ORG_COLORS.find((item) => item.key === key)?.label || 'Color generado';
  return `<div class="org-swatches" role="group" aria-label="Color de ${esc(user.name || 'organizador')}">${keys.map((key) => {
    const { cls, style } = orgColorAttrs(key);
    const on = key === current;
    return `<button type="button" class="org-swatch ${cls}${on ? ' on' : ''}"${style ? ` style="${esc(style)}"` : ''} data-org-color-pick="${esc(uid)}" data-color="${esc(key)}" aria-pressed="${on}" aria-label="${esc(label(key))}" title="${esc(label(key))}"><i></i></button>`;
  }).join('')}</div>`;
}
/**
 * v298: el nombre de un organizador en su color. Solo el nombre: la etiqueta («Agregó:», «Se anotó con:»,
 * «Registró:», «Efectivo $X a») queda neutra. Sin color conocido (no es organizador o no se leyeron los
 * colores), el nombre va sin color.
 */
function orgNameHtml(name, uid = '') {
  const clean = String(name || '').trim();
  if (!clean) return '';
  const colors = orgColors();
  const key = (uid && colors[String(uid)]) || orgColorFor(clean, app.users, colors);
  const { cls, style } = orgColorAttrs(key);
  return `<span class="org-name${cls ? ` ${cls}` : ''}"${style ? ` style="${esc(style)}"` : ''}>${esc(clean)}</span>`;
}
/** v298: texto escapado con cada nombre de organizador (en orden) en su color. names: [{ name, uid }]. */
function orgTextHtml(text, names) {
  const raw = String(text ?? '');
  let out = '';
  let from = 0;
  for (const item of names || []) {
    const name = String(item?.name || '').trim();
    if (!name) continue;
    const at = raw.indexOf(name, from);
    if (at < 0) continue;
    out += esc(raw.slice(from, at)) + orgNameHtml(name, item.uid);
    from = at + name.length;
  }
  return out + esc(raw.slice(from));
}
/**
 * v310: línea «Organiza: Gus» / «Organizan: Gus, Martín» debajo del lugar.
 * Orden alfabético; cada nombre lleva su color de Ajustes y la etiqueta/comas quedan neutras.
 */
function matchOrganizersLineHtml(m, { tag = 'div', cls = 'match-note match-organizers', id = '' } = {}) {
  const info = matchOrganizers(m, app.users);
  if (!info || !info.people.length) return '';
  const names = info.people.map((person) => orgNameHtml(person.name, person.uid)).join(', ');
  return `<${tag} class="${cls}"${id ? ` id="${id}"` : ''} data-organizers>${esc(info.label)} ${names}</${tag}>`;
}
function payMarkup(player, { hidePending = false } = {}) {
  const pending = hidePending ? '' : pendingStatusText(player);
  const waiting = awaitingText(player);
  const headline = paymentHeadline(player);
  const cls = player.paid === true ? 'ok' : 'no';
  // v297: sin «Pagó $X» arriba: un renglón por pago (medio × organizador).
  // v298: el renglón neutro y solo el nombre del organizador en su color.
  const collected = paymentCollectorLines(player);
  const line = collected
    ? collected.lines.map((item) => `<div class="pay-line pay-by">${orgTextHtml(item.text, [{ name: item.name }])}</div>`).join('')
    : (headline ? `<div class="pay-line ${cls}">${esc(headline)}</div>` : '');
  const badge = pending ? `<div class="pay-pending">${esc(pending)}</div>` : '';
  const hold = waiting
    ? `<div class="pay-pending" id="pay-awaiting">${awaitingItems(player).map((item) => orgTextHtml(awaitingItemText(item), [{ name: item.to, uid: item.toUid }])).join(' · ')}</div>`
    : '';
  return line + badge + hold;
}
function promoOf(player) {
  if (!player || player.waiting === true) return null;
  return promoForPlayer({ player, players: app.players, roster: app.roster, matches: app.matches, prices: app.prices });
}
function myAwaiting() {
  const uid = actor().uid;
  if (!uid) return [];
  const rows = [];
  for (const player of app.players || []) {
    for (const item of awaitingItems(player)) {
      if (item.toUid !== uid) continue;
      const match = knownMatches().find((entry) => entry.id === player.matchId);
      rows.push({ ...item, player, match });
    }
  }
  return rows;
}
// v292b: «Tenés N pagos para confirmar» vive en la zona de avisos de arriba (#confirm-top), en todas las pestañas.
const confirmKey = (row) => `${row.player.id}|${row.id}`;
function confirmKindLabel(item) {
  return item.kind === 'transfer' ? 'Transferencia' : item.kind === 'credit' ? 'Crédito' : 'Efectivo';
}
function confirmRowHtml(row, picked) {
  const text = `${suspendedName(row.player, row.player.name)} · ${esc(row.match ? fmtWhen(row.match) : '')} · ${confirmKindLabel(row)} ${esc(formatARS(row.amount))}`;
  const attrs = `data-confirm-ok="${esc(row.id)}" data-player="${esc(row.player.id)}"`;
  const attrsNo = `data-confirm-no="${esc(row.id)}" data-player="${esc(row.player.id)}"`;
  return `<li class="slot confirm-row" data-open-pay="${esc(row.player.id)}">
      <label class="checkline"><input type="checkbox" data-confirm-pick="${esc(row.id)}" data-player="${esc(row.player.id)}" aria-label="Elegir este pago"${picked ? ' checked' : ''}></label>
      <span class="confirm-text ${suspendedClass(row.player).trim()}">${text}</span>
      <div class="slot-actions"><button type="button" class="pay-mark" ${attrs} aria-label="Confirmar este pago">✅</button><button type="button" class="pay-mark" ${attrsNo} aria-label="Rechazar este pago">❌</button></div>
    </li>`;
}
function confirmTopHtml(rows) {
  const n = rows.length;
  const open = app.confirmOpen === true;
  const picks = app.confirmPicks instanceof Set ? app.confirmPicks : new Set();
  const all = rows.every((row) => picks.has(confirmKey(row)));
  const head = `<button type="button" class="remind-banner pay-confirm-toggle" id="confirm-banner" aria-expanded="${open ? 'true' : 'false'}" aria-controls="confirm-queue"><strong>Tenés ${n} ${n === 1 ? 'pago' : 'pagos'} para confirmar</strong><span class="pay-confirm-arrow" aria-hidden="true">${open ? '▴' : '▾'}</span></button>`;
  if (!open) return `<div class="pay-confirm-box">${head}</div>`;
  return `<div class="pay-confirm-box">${head}
    <div class="pay-confirm-body" id="confirm-queue">
      <div class="pay-confirm-toolbar">
        <label class="checkline"><input type="checkbox" id="confirm-all" aria-label="Seleccionar todos"${all ? ' checked' : ''}></label>
        <button type="button" class="btn primary" id="confirm-many">Confirmar seleccionados</button>
      </div>
      <ul class="slots" id="confirm-list">${rows.map((row) => confirmRowHtml(row, picks.has(confirmKey(row)))).join('')}</ul>
    </div>
  </div>`;
}
/**
 * v298: «Confirmar»/«Rechazar» del aviso «Confirmá lo que anotó X» abren la app en
 * #/confirmar-pago/{playerId}/{itemId}/{ok|no}. Se hace exactamente lo mismo que ✅/❌ de
 * «Tenés N pagos para confirmar» (resolveAwaiting, con la sesión de este organizador).
 */
const PAY_DECISION_HASH = /^#\/confirmar-pago\/([^/]+)\/([^/]+)\/(ok|no)\/?$/;
const PAY_DECISION_WAIT_MS = 20000;
function takePayDecisionHash() {
  const m = PAY_DECISION_HASH.exec(location.hash || '');
  if (!m) return false;
  const dec = (v) => { try { return decodeURIComponent(v); } catch { return v; } };
  app.payDecision = { playerId: dec(m[1]), itemId: dec(m[2]), accept: m[3] === 'ok', at: Date.now() };
  try { history.replaceState(history.state, '', `${location.pathname}${location.search}#/`); } catch { location.hash = '#/'; }
  setTimeout(runPayDecision, PAY_DECISION_WAIT_MS + 50);
  return true;
}
function runPayDecision() {
  const want = app.payDecision;
  if (!want || app.payDecisionBusy || !app.session?.user || !actor().uid) return;
  const row = myAwaiting().find((item) => item.player.id === want.playerId && item.id === want.itemId);
  if (!row) {
    if (Date.now() - want.at < PAY_DECISION_WAIT_MS) return;
    app.payDecision = null;
    toast('Ese pago ya no está para confirmar.');
    return;
  }
  app.payDecision = null;
  app.payDecisionBusy = true;
  void resolveConfirmRows([[row.player.id, row.id]], want.accept)
    .then(() => { if (!myAwaiting().some((item) => item.player.id === row.player.id && item.id === row.id)) toast(want.accept ? 'Pago confirmado' : 'Pago rechazado'); })
    .finally(() => { app.payDecisionBusy = false; });
}
function paintConfirmTop() {
  const box = $('#confirm-top');
  if (!box) return;
  bindConfirmTop();
  if (app.payDecision) setTimeout(runPayDecision, 0);
  const rows = app.session?.user ? myAwaiting() : [];
  if (!rows.length) {
    app.confirmOpen = false;
    app.confirmPicks = new Set();
    if (!box.hidden) { box.hidden = true; box.innerHTML = ''; delete box.dataset.html; }
    return;
  }
  const alive = new Set(rows.map(confirmKey));
  app.confirmPicks = new Set([...(app.confirmPicks || [])].filter((key) => alive.has(key)));
  const html = confirmTopHtml(rows);
  box.hidden = false;
  if (box.dataset.html !== html) {
    box.dataset.html = html;
    box.innerHTML = html;
  }
  const many = $('#confirm-many');
  if (many) many.disabled = app.confirmPicks.size === 0;
  const all = $('#confirm-all');
  if (all) all.indeterminate = app.confirmPicks.size > 0 && app.confirmPicks.size < rows.length;
}
async function resolveConfirmRows(list, accept) {
  try {
    for (const [playerId, id] of list) await resolveAwaiting(playerId, [id], accept);
  } catch (error) {
    if (isRosterDenied(error) || error?.code === 'permission-denied') showError('No se pudo guardar. Probá de nuevo en un rato.');
    else askNotice(saveErrorText(error, error?.message || 'No se pudo guardar.'));
  }
  for (const [playerId, id] of list) app.confirmPicks?.delete(`${playerId}|${id}`);
  pendingRender = false;
  render();
  paintConfirmTop();
}
function openConfirmPay(playerId) {
  const player = app.players.find((item) => item.id === playerId);
  const match = player ? knownMatches().find((item) => item.id === player.matchId) : null;
  if (!player || !match) { toast('No encontramos el partido de este pago.'); return; }
  if (canAdd(match, actor().uid)) openPaymentForm(match, player);
  else openAwaitingSheet(match, player);
}
function bindConfirmTop() {
  const box = $('#confirm-top');
  if (!box || box.dataset.bound === '1') return;
  box.dataset.bound = '1';
  box.addEventListener('click', (event) => {
    const toggle = event.target.closest('.pay-confirm-toggle');
    if (toggle) {
      app.confirmOpen = app.confirmOpen !== true;
      paintConfirmTop();
      return;
    }
    const ok = event.target.closest('[data-confirm-ok]');
    const no = event.target.closest('[data-confirm-no]');
    if (ok) { void resolveConfirmRows([[ok.dataset.player, ok.dataset.confirmOk]], true); return; }
    if (no) { void resolveConfirmRows([[no.dataset.player, no.dataset.confirmNo]], false); return; }
    if (event.target.closest('#confirm-many')) {
      const picks = [...box.querySelectorAll('[data-confirm-pick]:checked')].map((pick) => [pick.dataset.player, pick.dataset.confirmPick]);
      if (!picks.length) { toast('Elegí al menos un pago.'); return; }
      void resolveConfirmRows(picks, true);
      return;
    }
    if (event.target.closest('input, label')) return;
    const row = event.target.closest('[data-open-pay]');
    if (row) openConfirmPay(row.dataset.openPay);
  });
  box.addEventListener('change', (event) => {
    const all = event.target.closest('#confirm-all');
    if (all) {
      const rows = myAwaiting();
      app.confirmPicks = new Set(all.checked ? rows.map(confirmKey) : []);
      paintConfirmTop();
      return;
    }
    const pick = event.target.closest('[data-confirm-pick]');
    if (pick) {
      const key = `${pick.dataset.player}|${pick.dataset.confirmPick}`;
      if (!(app.confirmPicks instanceof Set)) app.confirmPicks = new Set();
      if (pick.checked) app.confirmPicks.add(key); else app.confirmPicks.delete(key);
      paintConfirmTop();
    }
  });
}
function olderDebts(player, skipIds) {
  // v300f: la misma persona por teléfono (p:) o por ficha de Jugadores (r:), sea cual sea la fila desde la que se abre.
  const keys = personKeys(player, app.players, app.roster);
  const skip = new Set(skipIds || []);
  const rows = [];
  for (const other of app.players) {
    if (!other || skip.has(other.id)) continue;
    const owed = amountOwed(other, { players: app.players, roster: app.roster, matches: knownMatches(), prices: livePrices(), ...rosterGate() });
    if (!(owed > 0)) continue;
    if (!sharePersonKey(personKeys(other, app.players, app.roster), keys)) continue;
    const match = knownMatches().find((item) => item.id === other.matchId);
    if (!match) continue;
    // v329: tras la compensación, lo de «Transfiere después» es de quien lo va a cobrar (dos partes si queda resto).
    for (const part of debtOwnerRows(other, match, owed, compensatedDateSet())) {
      rows.push({
        id: other.id,
        owed: part.owed,
        label: fmtWhen(match),
        organizerName: part.organizerName,
        date: match.date || '',
        time: match.time || '',
      });
    }
  }
  rows.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || String(a.id).localeCompare(String(b.id)));
  return rows;
}
/** v300: el «Transfiere después» de ese jugador es de otro organizador: no se toca. */
function otherPending(player) {
  const to = String(player?.pendingTo || '').trim();
  return !!to && !sameOrganizerIdentity(to, actor());
}
/** v299: ¿es el mismo cobrador? Por uid si se conocen los dos, si no por nombre. */
function sameCollector(a, b) {
  const x = collectorIdentity(a);
  const y = collectorIdentity(b);
  if (x.uid && y.uid) return x.uid === y.uid;
  return String(x.name || a || '').trim().toLowerCase() === String(y.name || b || '').trim().toLowerCase();
}
/**
 * Los cobros de un guardado. v299: `kept` son los que ya estaban cargados y el formulario no tocó
 * (cada uno { kind, name, amount }): entran como ya confirmados, sea quien sea el cobrador, y van primero.
 * Solo lo nuevo de otro organizador queda para confirmar.
 */
function receiptParts(args) {
  return buildReceiptParts(args, actor(), collectorIdentity, roundMoney);
}
function overpayText(rows) {
  const settlements = [];
  const credits = [];
  const pending = [];
  for (const row of rows || []) {
    for (const item of row.projected?.settlements || []) settlements.push(item);
    for (const item of row.projected?.credits || []) credits.push({ ...item, name: creditRecipient(row.player, row.match).name || item.name });
    for (const item of row.pending || []) pending.push(item);
  }
  const extra = roundMoney(settlements.reduce((sum, item) => sum + item.amount, 0) + credits.reduce((sum, item) => sum + item.amount, 0));
  const bits = [];
  if (settlements.length) bits.push(settlements.map((item) => `${formatARS(item.amount)} cancelan ${item.label}`).join(', '));
  if (credits.length) {
    const by = new Map();
    for (const item of credits) by.set(item.name, roundMoney((by.get(item.name) || 0) + item.amount));
    bits.push([...by.entries()].map(([name, amount]) => `${formatARS(amount)} quedan como saldo a favor con ${name}`).join(', '));
  }
  let text = extra > 0 ? `Paga ${formatARS(extra)} de más: ${bits.join('. ')}.` : '';
  if (pending.length) {
    const names = [...new Set(pending.map((item) => item.name).filter(Boolean))];
    const money = formatARS(roundMoney(pending.reduce((sum, item) => sum + item.amount, 0)));
    text = `${text} ${names.join(' y ')} tiene que confirmar ${money}.`.trim();
  }
  const confirm = extra > 0 ? `Paga ${formatARS(extra)} de más. ¿Guardar y ${bits.join(' y ')}?` : '';
  return { extra, text, confirm };
}
function promoBadgeHtml(promo) {
  if (!promo) return '';
  if (promo.special) {
    if (!promo.ownSpecial) return '';
    const text = promo.count >= 2 ? 'Promo especial' : promo.label;
    return `<div class="promo-badge special-badge">${esc(text)}</div>`;
  }
  return `<div class="promo-badge">${esc(promo.label)}</div>`;
}
function promoBadge(player) {
  const promo = promoOf(player);
  if (!promo) return '';
  // v350: la Promo especial va en el mismo lugar que la promo normal.
  return promoBadgeHtml(promo);
}
function sortedMatches() {
  return [...app.matches].sort((a, b) => (a.startsAt ?? toEpoch(a.date, a.time)) - (b.startsAt ?? toEpoch(b.date, b.time)));
}

/* ───────── router ───────── */
function route() {
  const h = location.hash.replace(/^#\/?/, '');
  const [name, id, extra] = h.split('/');
  if (name === 'partido' && id && extra === 'equipos') return { name: 'teams', id: decodeURIComponent(id) };
  if (name === 'partido' && id) return { name: 'match', id: decodeURIComponent(id) };
  if (name === 'historial') return { name: 'history' };
  if (name === 'estadisticas') {
    const modes = ['jugador', 'dia', 'mes', 'anio'];
    const parts = h.split('/');
    const asked = parts[1] === 'partido' ? 'dia' : parts[1];
    const mode = modes.includes(asked) ? asked : 'jugador';
    const raw = modes.includes(asked) ? parts.slice(2).join('/') : '';
    let picked = '';
    try { picked = raw ? decodeURIComponent(raw) : ''; } catch { picked = raw; }
    return { name: 'stats', mode, id: picked };
  }
  if (name === 'registro') return { name: 'registro', section: id === 'pagos' ? 'pagos' : 'partidos' };
  if (name === 'jugadores' && id === 'duplicados') return { name: 'roster-dups' };
  if (name === 'jugadores' || name === 'pagos') return { name: 'roster' };
  if (name === 'a-confirmar') return { name: 'pending' };
  if (name === 'usuarios') return { name: 'users' };
  if (name === 'jugador' && id) {
    let rosterId = id;
    let share = extra && extra !== '-' ? extra : '';
    let key = h.split('/')[3] || '';
    try { rosterId = decodeURIComponent(id); } catch { /* el id queda como vino */ }
    try { share = share ? decodeURIComponent(share) : ''; } catch { /* el token queda como vino */ }
    try { key = key ? decodeURIComponent(key) : ''; } catch { /* la clave queda como vino */ }
    return { name: 'profile', id: rosterId, share, key };
  }
  return { name: 'home' };
}
let releaseAnonymousLock = null;
let redrawLogin = null;
let releaseLogin = null;
let onStoreView = () => {};
async function bootGuestPlayer() {
  lockShell();
  document.documentElement.classList.add('anon-lock');
  // v261: «Cargando…» de entrada, hasta saber el organizador del link.
  showGuestLoading();
  app.guestPlayer = true;
  const id = route().id;
  const share = route().share || '';
  const linkKey = route().key || '';
  if (!app.session) {
    app.session = openSession();
    await app.session.init();
  }
  if (app.session.user) return;
  if (!app.store) {
    app.store = await createStore(() => {}, { guestRosterId: id, shareToken: share, linkKey });
    const demo = document.getElementById('demo-banner');
    if (demo) demo.hidden = app.store.mode === 'firebase';
    app.store.setActor(null);
    app.store.subscribe(onStoreView);
    return;
  }
  if (typeof app.store.listenAsGuest === 'function') app.store.listenAsGuest(id, share, linkKey);
  else render();
}
function lockShell() {
  document.documentElement.classList.add('signed-out');
  const stack = document.getElementById('topstack');
  if (!stack) return;
  stack.inert = true;
  stack.setAttribute('aria-hidden', 'true');
}
function unlockShell() {
  document.documentElement.classList.remove('signed-out');
  const stack = document.getElementById('topstack');
  if (stack) {
    stack.inert = false;
    stack.removeAttribute('aria-hidden');
  }
  requestAnimationFrame(placeBars);
}
takePayDecisionHash();
window.addEventListener('hashchange', () => {
  takePayDecisionHash();
  if (!app.session?.user) {
    lockShell();
    if (isPlayerDeepLink(location.hash)) {
      if (releaseLogin) releaseLogin();
      else void bootGuestPlayer();
      return;
    }
    if (releaseAnonymousLock) {
      const go = releaseAnonymousLock;
      releaseAnonymousLock = null;
      document.documentElement.classList.remove('anon-lock');
      go();
      return;
    }
    document.documentElement.classList.remove('anon-lock');
    if (redrawLogin) redrawLogin();
    return;
  }
  if (releaseAnonymousLock) {
    if (isPlayerDeepLink(location.hash)) {
      showAnonymousDenial();
      return;
    }
    const go = releaseAnonymousLock;
    releaseAnonymousLock = null;
    document.documentElement.classList.remove('anon-lock');
    requestAnimationFrame(placeBars);
    go();
    return;
  }
  const next = route();
  if (next.name === 'profile') {
    if (app.profileViaMatchId !== next.id) {
      app.profileMatchId = null;
      app.profileViaMatchId = null;
    }
  } else app.profileViaMatchId = null;
  render();
});

/* Al abrir la app (sesión nueva) siempre entra Próximos partidos, con “más adelante” cerrado.
   Recargar o volver atrás, en la misma sesión, deja la pestaña y el desplegable como estaban. */
function rememberLater(open) {
  app.showLater = !!open;
  try {
    if (app.showLater) sessionStorage.setItem('f7c-later', '1');
    else sessionStorage.removeItem('f7c-later');
  } catch { /* modo privado */ }
}
function openOnUpcoming() {
  try {
    if (sessionStorage.getItem('f7c-session')) {
      app.showLater = sessionStorage.getItem('f7c-later') === '1';
      return;
    }
    sessionStorage.setItem('f7c-session', '1');
    sessionStorage.removeItem('f7c-tab');
    sessionStorage.removeItem('f7c-later');
    const name = (location.hash || '').replace(/^#\/?/, '').split('/').filter(Boolean)[0] || '';
    const section = name === '' || name === 'jugadores' || name === 'pagos' || name === 'historial' || name === 'estadisticas' || name === 'registro';
    if (section && location.hash && location.hash !== '#/' && location.hash !== '#') {
      history.replaceState(null, '', `${location.pathname}${location.search}#/`);
    }
  } catch { /* modo privado */ }
}
openOnUpcoming();
if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
  const mqTeamsLand = window.matchMedia('(orientation: landscape) and (max-height: 560px)');
  mqTeamsLand.addEventListener?.('change', (e) => {
    if (e.matches && document.documentElement.classList.contains('view-teams')) window.scrollTo(0, 0);
  });
}

/* ───────── render ───────── */
function savedTab() {
  try {
    const value = sessionStorage.getItem('f7c-tab');
    if (value === 'roster' || value === 'history' || value === 'home' || value === 'stats' || value === 'registro') return value;
  } catch {}
  return 'home';
}
function hashForTab(tab) {
  if (tab === 'history') return '#/historial';
  if (tab === 'roster') return '#/jugadores';
  if (tab === 'stats') return '#/estadisticas';
  if (tab === 'registro') return '#/registro';
  return '#/';
}
function tabFor(r) {
  if (r.name === 'history') return 'history';
  if (r.name === 'roster' || r.name === 'roster-dups') return 'roster';
  if (r.name === 'stats') return 'stats';
  if (r.name === 'registro') return 'registro';
  if (r.name === 'pending' || r.name === 'home') return 'home';
  if (r.name === 'match' || r.name === 'teams') {
    const match = matchById(r.id);
    return match?.date && match.date < todayISO() ? 'history' : 'home';
  }
  if (r.name === 'profile') {
    if (app.profileMatchId) {
      const match = matchById(app.profileMatchId);
      return match?.date && match.date < todayISO() ? 'history' : 'home';
    }
    return 'roster';
  }
  return savedTab();
}
function paintTabs(r) {
  const tab = tabFor(r);
  if (r.name === 'home' || r.name === 'roster' || r.name === 'history' || r.name === 'stats' || r.name === 'registro' || r.name === 'pending') {
    try { sessionStorage.setItem('f7c-tab', tab); } catch {}
  }
  document.querySelectorAll('#tabbar a').forEach((link) => {
    const on = link.dataset.tab === tab;
    if (on) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  document.querySelector('#tabbar a[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  const root = r.name === 'home' || r.name === 'roster' || r.name === 'history' || r.name === 'registro' || r.name === 'pending' || (r.name === 'stats' && !r.id);
  $('#btn-back').hidden = root || !app.loaded;
  requestAnimationFrame(placeBars);
}
function placeBars() {
  const header = document.querySelector('.topbar');
  const bar = document.getElementById('tabbar');
  const slot = document.getElementById('tab-slot');
  const action = document.querySelector('#view .actionbar');
  if (header) document.documentElement.style.setProperty('--header-h', `${header.offsetHeight}px`);
  if (bar) {
    document.documentElement.style.setProperty('--tabbar-h', `${bar.offsetHeight}px`);
    if (slot && bar.parentElement === document.getElementById('sheet')) slot.style.minHeight = `${bar.offsetHeight}px`;
  }
  document.documentElement.style.setProperty('--actionbar-h', `${action ? action.offsetHeight : 0}px`);
}
let renderKey = '';
let viewHtml = '';
// Misma pantalla y mismos datos: no se reemplaza el DOM, así no parpadea ni se pierde el scroll ni lo elegido.
function replaceView(html) {
  if (html === viewHtml) return false;
  viewHtml = html;
  $('#view').innerHTML = html;
  return true;
}
function playerLinkDenied(id) {
  if (app.profileViaMatchId === id) return false;
  const person = (app.roster || []).find((row) => row.id === id);
  return !person || !rosterHeldBy(person, actor());
}
function render() {
  markOnce('f7c-first-render');
  if (app.loaded) markOnce('f7c-data-visible');
  rosterRevealJustScrolled = false;
  if (!app.session?.user) {
    lockShell();
    if (isPlayerDeepLink(location.hash)) {
      document.documentElement.classList.add('anon-lock');
      if (!app.loaded) return;
      const id = route().id;
      const person = (app.roster || []).find((row) => row.id === id);
      // v261: si el token no se pudo leer, el error se muestra aunque guestReady
      // siga en falso (los partidos nunca se piden). v247: si todavía se espera,
      // solo «Cargando…»: la lista no aparece ni un instante.
      const linkState = guestLinkSignupState({
        token: route().share || '',
        organizer: linkOrganizer(),
        shareError: app.guestShareError,
      });
      if (linkState === 'error') { showGuestShareError(); return; }
      if (linkState === 'loading' || app.guestReady === false) { showGuestLoading(); return; }
      if (app.store?.linkInvalid === true) showLinkInvalid();
      else if (person) renderPlayerSignup(person);
      else showAnonymousDenial();
    }
    return;
  }
  if (document.documentElement.classList.contains('signed-out')) unlockShell();
  const r = route();
  document.documentElement.classList.toggle('view-teams', r.name === 'teams');
  if (document.documentElement.classList.contains('anon-lock')) {
    if (releaseAnonymousLock) return;
    if (r.name === 'profile' && playerLinkDenied(r.id)) {
      const person = (app.roster || []).find((row) => row.id === r.id);
      const view = playerLinkView({ person, held: false, rosterReady: app.rosterReady });
      if (view === 'signup') renderPlayerSignup(person);
      else if (view === 'loading') showGuestLoading();
      else showAnonymousDenial();
      return;
    }
    document.documentElement.classList.remove('anon-lock');
    requestAnimationFrame(placeBars);
  }
  const hello = $('#hello-name');
  if (hello) hello.textContent = givenName({ name: actor().name }) || actor().name || '';
  const key = `${r.name}:${r.mode || ''}:${r.section || ''}:${r.id || ''}`;
  const same = key === renderKey;
  renderKey = key;
  const savedScroll = app.oweReturnScroll;
  const y = savedScroll != null ? savedScroll : (same ? (document.scrollingElement?.scrollTop || 0) : 0);
  paintTabs(r);
  if (r.name !== 'profile') app.signupDraft = null;
  if (!app.loaded) return;
  claimReveal();
  // v304: datos que no se ven en Próximos: se piden al entrar a su pantalla (si ya llegaron, no cambia nada).
  if (typeof app.store?.ensureData === 'function' && !app.guestPlayer) {
    // v313: Historial (y la ventana de 120 días) se cargan bajo demanda, no al abrir Próximos.
    if (r.name === 'history' || r.name === 'stats' || r.name === 'profile' || (r.name === 'roster' && (app.rosterDebtors === true || app.rosterTransferLater === true || sortsByPlayed(app.rosterFilters)))) app.store.ensureData('history');
    if (r.name === 'history' || r.name === 'stats' || r.name === 'match') app.store.ensureData('compensations');
    if (r.name === 'registro') app.store.ensureData('log');
    if (r.name === 'stats') app.store.ensureData('expenses');
    if (r.name === 'profile' || r.name === 'match') app.store.ensureData('profile');
    // v312: Jugadores (roster) se difiere solo en Próximos; cualquier otra pantalla lo pide al toque.
    // Próximos y «a confirmar» (renderHome) lo reciben solos poco después de matchesReady.
    if (r.name !== 'home' && r.name !== 'pending') app.store.ensureData('roster');
  }
  if (r.name === 'match') renderMatch(r.id);
  else if (r.name === 'teams') renderTeams(r.id);
  else if (r.name === 'history') renderHistory();
  else if (r.name === 'stats') renderStats(r);
  else if (r.name === 'registro') renderRegistro(r);
  else if (r.name === 'roster') renderRoster();
  else if (r.name === 'roster-dups') renderDuplicateSearch();
  else if (r.name === 'profile') renderProfile(r.id);
  else if (r.name === 'users') renderUsers();
  else renderHome(r.name === 'pending');
  paintActivity();
  paintConfirmTop();
  armOrganizerPush();
  requestAnimationFrame(placeBars);
  scheduleDeferredDebtData(r);
  if (app.revealPlayerId && !app.revealShown) settleRevealedPlayer();
  const revealingHere = !!(app.revealPlayerId && !app.revealShown && addedPlayerRow(app.revealPlayerId));
  if (same && y > 0 && !revealingHere && !rosterRevealJustScrolled) {
    const top = y;
    requestAnimationFrame(() => {
      if (app.revealUserMoved) return;
      if (app.revealPlayerId && !app.revealShown) return;
      if ((document.scrollingElement?.scrollTop || 0) !== top) document.scrollingElement.scrollTop = top;
    });
  }
}

// v353: el detalle del partido y Jugadores muestran deudas de días anteriores.
// Esos datos se piden después del primer dibujo, así la pantalla abre igual de rápido.
function routeNeedsDebtData(name) {
  return name === 'match' || name === 'roster';
}
let deferredDebtLoad = null;
function scheduleDeferredDebtData(r) {
  if (!routeNeedsDebtData(r.name) || app.guestPlayer || !app.session?.user) return;
  const store = app.store;
  if (store?.mode !== 'firebase' || typeof store.ensureData !== 'function') return;
  if (store._lazyWanted?.has('history')) return;
  if (r.name === 'match' && !$('#slots')) return;
  // Ensanchar la escucha cancela la inicial: esperar a que lleguen los jugadores actuales.
  const initialReady = () => !store.state || (store.state.matchesReady !== false && Array.isArray(store._buckets?.players?.narrow));
  if (!initialReady()) return;
  if (deferredDebtLoad?.store === store) return;
  const job = { store, done: false, timer: 0 };
  deferredDebtLoad = job;
  const run = () => {
    if (job.done) return;
    job.done = true;
    clearTimeout(job.timer);
    if (deferredDebtLoad === job) deferredDebtLoad = null;
    if (app.store !== store || app.guestPlayer || !app.session?.user) return;
    if (!routeNeedsDebtData(route().name) || !initialReady()) return;
    if (store._lazyWanted?.has('history')) return;
    try { store.ensureData('history'); } catch { /* sin conexión: se muestran los datos que haya */ }
  };
  // Respaldo si la página pasa a segundo plano y el navegador no dibuja cuadros.
  job.timer = setTimeout(run, 500);
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(run, 0)));
  }
}

function debtDataSnapshot() {
  return [app.matches, app.history, app.players, app.roster, app.prices, app.credits, app.creditsError,
    app.compensations, app.rosterWatch, app.rosterCovered, app.rosterDates];
}
function sameDebtData(a, b) {
  return !!a && !!b && a.length === b.length && a.every((value, i) => value === b[i]);
}

function addedPlayerRow(id) {
  const safe = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(String(id || '')) : String(id || '');
  if (!safe) return null;
  return document.querySelector(`#view [data-player="${safe}"]`);
}

// En producción el alta escribe varios documentos. El snapshot pinta la fila
// antes de que addPlayer termine, a veces en el medio o en la espera, y un
// snapshot posterior reemplaza el DOM. Se marca el partido antes de escribir
// y se sigue la fila nueva en cada redibujado.
function startReveal(matchId) {
  clearTimeout(app.revealTimer);
  stopRevealFollow();
  app.revealUserMoved = false;
  app.revealShown = false;
  app.revealWatch = {
    matchId,
    before: new Set((app.players || []).filter((p) => p.matchId === matchId).map((p) => p.id)),
    until: Date.now() + 8000,
  };
  app.revealPlayerId = '';
}
function claimReveal() {
  const watch = app.revealWatch;
  if (!watch) return;
  if (Date.now() > watch.until) {
    app.revealWatch = null;
    app.revealPlayerId = '';
    return;
  }
  if (app.revealPlayerId && (app.players || []).some((p) => p.id === app.revealPlayerId)) return;
  const added = (app.players || []).filter((p) => p.matchId === watch.matchId && !watch.before.has(p.id));
  const host = added.find((p) => !p.invitedBy) || added[0];
  if (!host?.id) return;
  app.revealPlayerId = host.id;
  armRevealWatch(host.id);
}

/** Cuánto hay que mover el scroll para que la fila se vea entera, entre el encabezado y la barra de abajo. */
function revealScrollDelta(row) {
  const vv = window.visualViewport;
  const viewTop = vv ? vv.offsetTop : 0;
  const viewBottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
  const stackBottom = document.querySelector('.topstack')?.getBoundingClientRect().bottom ?? viewTop;
  const topLimit = Math.max(stackBottom, viewTop) + 8;
  const actionTop = document.querySelector('#view .actionbar')?.getBoundingClientRect().top;
  let bottomLimit = Math.min(actionTop > topLimit ? actionTop : viewBottom, viewBottom) - 8;
  const box = row.getBoundingClientRect();
  if (box.height <= 0) return 0;
  if (!(bottomLimit > topLimit)) bottomLimit = viewBottom - 8;
  if (box.height > bottomLimit - topLimit) return box.top - topLimit;
  if (box.bottom > bottomLimit) return box.bottom - bottomLimit;
  if (box.top < topLimit) return box.top - topLimit;
  return 0;
}

/** Baja una sola vez hasta el jugador recién anotado. */
function revealAddedPlayer() {
  const id = app.revealPlayerId;
  if (!id || app.revealShown) return false;
  const row = addedPlayerRow(id);
  if (!row) return false;
  if (!row.classList.contains('just-added')) row.classList.add('just-added');
  const scroller = document.scrollingElement || document.documentElement;
  const delta = revealScrollDelta(row);
  app.revealAdjusting = true;
  try {
    if (Math.abs(delta) > 1) scroller.scrollTop += delta;
  } finally {
    app.revealAdjusting = false;
  }
  return true;
}

function stopRevealFollow() {
  (app.revealKicks || []).forEach((timer) => clearTimeout(timer));
  app.revealKicks = [];
  app.revealShown = true;
  app.revealWatch = null;
}

function settleRevealedPlayer() {
  if (!app.revealPlayerId || app.revealShown) return;
  if (!revealAddedPlayer()) return;
  stopRevealFollow();
}

function armRevealWatch(id) {
  clearTimeout(app.revealTimer);
  (app.revealKicks || []).forEach((timer) => clearTimeout(timer));
  const poll = [0, 50, 150, 400];
  app.revealKicks = poll.map((ms) => setTimeout(() => {
    if (app.revealShown || app.revealPlayerId !== id) return;
    settleRevealedPlayer();
  }, ms));
  app.revealTimer = setTimeout(() => {
    if (app.revealPlayerId !== id) return;
    (app.revealKicks || []).forEach((timer) => clearTimeout(timer));
    app.revealKicks = [];
    app.revealShown = true;
    app.revealWatch = null;
    app.revealPlayerId = '';
  }, 2500);
}

function watchRevealViewport() {
  const cancel = () => {
    if (app.revealAdjusting) return;
    app.revealUserMoved = true;
    if (!app.revealPlayerId && !(app.revealKicks || []).length) return;
    stopRevealFollow();
  };
  window.addEventListener('scroll', cancel, { passive: true });
  document.addEventListener('scroll', cancel, { capture: true, passive: true });
  window.addEventListener('wheel', cancel, { passive: true });
  window.addEventListener('touchstart', cancel, { passive: true });
  window.addEventListener('pointerdown', cancel, { passive: true });
}

function placeOf(match) {
  return venueLabel(match, app.venues);
}
function capOf(match) {
  return matchCapacity(match);
}
// v239: el ícono de arriba es un atajo. Un toque: el partido en juego (o el
// próximo). Dos toques seguidos: los Equipos de ese partido.
let brandTapTimer = null;
function brandIconTap() {
  if (brandTapTimer) {
    clearTimeout(brandTapTimer);
    brandTapTimer = null;
    goShortcut(true);
    return;
  }
  brandTapTimer = setTimeout(() => {
    brandTapTimer = null;
    goShortcut(false);
  }, SHORTCUT_DOUBLE_MS);
}
function goShortcut(teams) {
  const match = shortcutMatch(app.matches, Date.now());
  if (!match) toast('No hay partidos próximos');
  if (sheet.open) closeSheet();
  const hash = shortcutHash(match, teams);
  if (location.hash !== hash) location.hash = hash;
}

function knownMatches() {
  const byId = new Map();
  for (const match of [...(app.matches || []), ...(app.history || [])]) {
    if (match?.id) byId.set(match.id, match);
  }
  return [...byId.values()];
}

/**
 * v329: días con el cálculo de compensación hecho (documento compensations/{fecha}).
 * Ojo: app.rosterDates NO son esos días: son los días del historial cuya consulta de partidos ya volvió
 * (lo usa settledDates para saber si la plata del día está cargada). Por eso acá solo cuentan las compensaciones.
 */
function compensatedDateSet() {
  // v329: las compensaciones se escuchan al entrar a Historial/Estadísticas/partido o poco después del arranque;
  // si una deuda se calcula antes, se piden ya (ensureData no vuelve a escuchar si ya está escuchando).
  if (app.store?.mode === 'firebase' && typeof app.store.ensureData === 'function') {
    try { app.store.ensureData('compensations'); } catch { /* sin conexión: se usan las que haya */ }
  }
  const dates = new Set();
  for (const row of app.compensations || []) {
    const date = String(row?.date || row?.id || '');
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) dates.add(date);
  }
  return dates;
}

function rosterGate() {
  // v329: compensatedDates = días con compensación hecha (para pasar la deuda de «Transfiere después»).
  const compensatedDates = compensatedDateSet();
  if (app.store?.mode !== 'firebase') return { compensatedDates };
  const watch = new Set(app.rosterWatch || []);
  if (!watch.size) return { compensatedDates };
  return {
    watch,
    covered: new Set(app.rosterCovered || []),
    settledDates: new Set(app.rosterDates || []),
    compensatedDates,
  };
}

/**
 * v302: en Firebase, el historial muestra los partidos de arriba que ya tienen sus jugadores (y la plata del día
 * lista), hasta el primero que todavía falta. Lo que termina de cargar se suma abajo y la lista no se corre
 * mientras carga (antes un partido aparecía en el medio y un toque caía en otra tarjeta). Si la carga de
 * jugadores falló, muestra los que llegaron, como antes.
 */
function historyShown(matches) {
  if (app.store?.mode !== 'firebase') return matches || [];
  const watch = new Set(app.rosterWatch || []);
  if (!watch.size) return [];
  const covered = new Set(app.rosterCovered || []);
  const list = matches || [];
  if (app.rosterError) return list.filter((match) => covered.has(match.id));
  const settled = new Set(app.rosterDates || []);
  const all = knownMatches();
  const shown = [];
  for (const match of list) {
    if (!covered.has(match.id)) break;
    if (watch.has(match.date) && !dayMoneyReady(match.date, all, covered, settled)) break;
    shown.push(match);
  }
  return shown;
}

function historyNearEnd() {
  if (route().name !== 'history' || !app.historyHasMore || app.historyLoading) return;
  if (app.store?.mode === 'firebase' && (app.history || []).some((match) => (app.rosterWatch || []).includes(match.date) && !(app.rosterCovered || []).includes(match.id))) return;
  // v325: con «Partidos con deudores» no hay botón «Cargar más», así que sigue trayendo páginas solo,
  // aunque la lista filtrada sea larga. Si falló la carga, no reintenta en loop (queda el aviso de error).
  if (app.historyDebtors === true) {
    if (!app.historyError) app.store.loadMoreHistory?.();
    return;
  }
  const scroller = document.scrollingElement || document.documentElement;
  const remain = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
  if (remain < 800) app.store.loadMoreHistory?.();
}
function pastRosterPending(match) {
  if (app.store?.mode !== 'firebase' || !match?.date) return false;
  const watch = app.rosterWatch || [];
  if (!watch.includes(match.date)) return false;
  return !(app.rosterCovered || []).includes(match.id);
}

/**
 * v302: en «Faltan pagar (que anoté yo)» el invitado va con su nombre y «(Inv. de X)»
 * («Invitado 1 (Inv. de X)»; el automático «Invitado 1 (X)» no repite a X). Un solo renglón: lo largo se corta con «…».
 */
function oweName(player) {
  const base = shownName(player);
  if (!isGuest(player)) return base;
  const host = friendHostLabel(player);
  if (!host) return base;
  const plain = isAutoGuestName(base) ? base.replace(/\s\(.+\)$/, '') : base;
  return guestListedName(plain, host);
}
/**
 * v302: cada invitado va justo debajo de quien lo invitó si esa persona también está en la lista
 * (su anfitrión directo o, si no, el que lo trajo primero). Si no está (pagó), el invitado queda en su lugar.
 */
function oweRowsOrdered(rows, matchId) {
  const list = rows || [];
  const ids = new Set(list.map((row) => row.id));
  const byId = playerIndex(matchId);
  const hostOf = new Map();
  for (const row of list) {
    const player = byId.get(row.id);
    if (!player || !isGuest(player)) continue;
    const direct = String(player.invitedBy || '');
    const root = rootInviterId(player, byId);
    const host = [direct, root].find((id) => id && id !== row.id && ids.has(id));
    if (host) hostOf.set(row.id, host);
  }
  const out = [];
  const placed = new Set();
  const place = (row) => {
    if (placed.has(row.id)) return;
    placed.add(row.id);
    out.push(row);
    for (const guest of list) if (hostOf.get(guest.id) === row.id) place(guest);
  };
  for (const row of list) if (!hostOf.has(row.id)) place(row);
  for (const row of list) place(row);
  return out;
}
function oweBox(m) {
  const debt = organizerMatchDebt({
    match: m,
    players: app.players, roster: app.roster,
    matches: knownMatches(),
    prices: livePrices(),
    organizer: { uid: actor().uid, name: actor().name },
    ...rosterGate(),
  });
  if (!(debt.total > 0)) return '';
  const open = app.oweOpen?.has(m.id) === true;
  const rows = oweRowsOrdered(debt.rows, m.id).map((row) => {
    const player = app.players.find((item) => item.id === row.id);
    const name = player ? oweName(player) : row.name;
    // v296: «transf. después» antes del monto, en el ámbar de «Transfiere después»; el nombre largo se corta con «…».
    const later = player && paymentParts(player).pending > 0 ? '<i class="owe-mark">transf. después</i>' : '';
    const pr = player ? promoOf(player) : null;
    // v349: la Promo especial va en el mismo lugar que la promo normal, con su cartel naranja.
    const tag = pr && pr.label
      ? `<span class="owe-detail"><span class="promo-badge${pr.special ? ' special-badge' : ''}">${esc(pr.label)}</span></span>`
      : '';
    return `<li><button type="button" class="owe-player${player ? suspendedClass(player) : ''}" data-owe-player="${esc(row.id)}"><span class="owe-name">${player ? suspendedName(player, name) : esc(name)}</span>${later}<b>${esc(formatARS(row.owed))}</b>${tag}</button></li>`;
  }).join('');
  return `<div class="owe-box${open ? ' open' : ''}" data-owe="${esc(m.id)}">
    <button type="button" class="owe-toggle" data-owe-toggle="${esc(m.id)}" aria-expanded="${open ? 'true' : 'false'}" aria-label="${open ? 'Ocultar quién falta pagar' : 'Ver quién falta pagar'}">
      <span>Faltan pagar (que anoté yo): <b>${esc(formatARS(debt.total))}</b></span>
      <svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
    </button>
    <ul class="owe-list"${open ? '' : ' hidden'}>${rows}</ul>
  </div>`;
}

function matchCard(m, opts = {}) {
  const n = playersOf(m.id).length;
  const cap = capOf(m);
  const [, mo, d] = m.date.split('-').map(Number);
  const rel = relativeLabel(m.date);
  const hour = shortHour(m.time) || '--:--';
  const price = formatARS(priceOfMatch(m, livePrices()));
  const history = opts.fullDate === true;
  const court = history ? '' : courtMark(m);
  const when = court ? `${hour} ${court} (${price})` : `${hour} (${price})`;
  const note = history || !m.note ? '' : `<div class="match-note">${esc(m.note)}</div>`;
  const waiting = history || !waitingOf(m.id).length ? '' : `<div class="match-note">${waitingOf(m.id).length} en espera</div>`;
  const debt = history || rel === 'Hoy' ? oweBox(m) : '';
  const clock = clockTime(m.time) || hour.replace(/hs$/, '');
  const spots = Math.max(0, Math.min(Number(cap) || 0, 24));
  const filled = Math.max(0, Math.min(n, spots));
  const dots = spots ? `<span class="trial-only trial-dots" aria-hidden="true">${Array.from({ length: spots }, (_, i) => `<i class="${i < filled ? 'on' : ''}"></i>`).join('')}</span>` : '';
  return `
  <li class="match-item"><a class="match-card" href="#/partido/${encodeURIComponent(m.id)}" data-id="${esc(m.id)}" data-date="${esc(m.date)}" data-note="${esc(m.note || '')}">
    <div class="datebox"><div class="dw">${DIAS_CORTOS[weekdayOf(m.date)]}</div><div class="dd">${d}</div><div class="dm">${MESES_CORTOS[mo - 1]}</div></div>
    <div class="match-info">
      <div class="${history ? 'match-day' : 'match-weekday'}">${esc(weekdayDate(m.date))}</div>
      <div class="match-time">${rel ? `<span class="badge">${rel}</span>` : ''}${m.cancelled ? '<span class="badge bad">Cancelado</span>' : ''}<span class="match-when">${esc(when)}</span>${m.toConfirm === true && !m.cancelled ? '<span class="badge to-confirm">A confirmar</span>' : ''}<span class="trial-only trial-break"></span><span class="trial-only trial-clock">${esc(clock)}</span>${court ? `<span class="trial-only trial-court">${esc(court)}</span>` : ''}<span class="trial-only trial-price">${esc(price)}</span></div>
      <div class="match-note" data-venue>${esc(placeOf(m))}</div>
      ${matchOrganizersLineHtml(m)}
      ${note}
      ${waiting}
      <span class="trial-only trial-enrolled">Jugadores anotados</span>
      ${dots}
    </div>
    <div class="count ${n >= cap ? 'full' : ''}" aria-label="${n} de ${cap} anotados">
      <div class="num">${n}<small>/${cap}</small></div>
      <div class="bar"><i style="width:${Math.min(100, (n / cap) * 100)}%"></i></div>
    </div>
  </a>${debt}</li>`;
}

/** v253: el «Cargando…» de siempre, en lugar de un «No hay…» antes de que lleguen los datos. */
function loadingHtml(id) {
  return `<div class="loading" id="${esc(id)}">Cargando…</div>`;
}
function statsDataReady() {
  return app.matchesReady !== false && app.historyReady !== false && statsMonthReady(todayISO().slice(0, 7));
}

function renderHome(focusPending = false) {
  const upcoming = currentMatches(app.matches);
  const { next, later } = splitNear(upcoming);
  const open = app.showLater && later.length > 0;
  const emptyHint = later.length
    ? 'Los que vienen después están en el botón de abajo.'
    : 'Agregá uno a mano o pegá un mensaje del grupo de WhatsApp.';
  if (!replaceView(`
    ${pendingSignupBlock()}${sanctionPingsHtml()}${reminderBanners(next, { dismissible: true })}
    <h2 class="section">Próximos 7 días</h2>
    ${next.length ? `<ul class="match-list" id="list-next">${next.map(matchCard).join('')}</ul>` : (!later.length && app.matchesReady === false ? loadingHtml('home-loading') : `
      <div class="empty" id="home-empty"><div class="big">⚽</div><p><b>No hay partidos en los próximos 7 días.</b></p>
      <p class="small">${emptyHint}</p></div>`)}
    ${later.length ? `<button type="button" class="later-toggle" id="btn-later" aria-expanded="${open ? 'true' : 'false'}">${open ? 'Ocultar más adelante' : `Ver más adelante (${later.length})`}</button>` : ''}
    ${open ? `<h2 class="section">Más adelante</h2><ul class="match-list" id="list-later">${later.map(matchCard).join('')}</ul>` : ''}
    <div class="actionbar"><div class="actionbar-inner">
      <button class="btn" id="btn-import">${ICON.paste}Importar texto</button>
      <button class="btn primary" id="btn-add-match">${ICON.plus}Agregar partido</button>
    </div></div>`)) return;
  $('#btn-add-match').onclick = () => openMatchForm();
  $('#btn-import').onclick = () => openImport();
  const laterBtn = $('#btn-later');
  if (laterBtn) laterBtn.onclick = () => { rememberLater(!app.showLater); renderHome(); };
  bindReminderBanners();
  const pending = $('#jugadores-a-confirmar') || $('#pending-signups');
  if (pending) pending.onclick = (event) => {
    const dropX = event.target.closest('[data-drop-dismiss]');
    if (dropX) return run(app.store.dismissDropNotice(dropX.dataset.dropDismiss));
    const dropUp = event.target.closest('[data-drop-promote]');
    if (dropUp) return promoteFromDropNotice(dropUp.dataset.dropPromote, dropUp.dataset.match);
    const sgBtn = event.target.closest('[data-sg-accept], [data-sg-reject], [data-sg-wait]');
    if (sgBtn) {
      const kind = sgBtn.hasAttribute('data-sg-accept') ? 'accept' : (sgBtn.hasAttribute('data-sg-wait') ? 'wait' : 'reject');
      return sgOrganizerAction(kind, String(sgBtn.dataset.sgIds || '').split(',').filter(Boolean), sgBtn.dataset.sgHost || '');
    }
    const accept = event.target.closest('[data-accept]');
    if (accept) {
      const player = app.players.find((item) => item.id === accept.dataset.accept);
      if (!player || !canConfirmSpot(player, actor().uid)) return;
      return confirmPlayerPlace(player, 'Aceptado');
    }
    const reject = event.target.closest('[data-reject]');
    if (reject) {
      const player = app.players.find((item) => item.id === reject.dataset.reject);
      return rejectPendingSpot(player);
    }
    const dismiss = event.target.closest('[data-dismiss-waits]');
    if (dismiss) {
      // v331: la × cierra los avisos de «se anotó en la lista de espera» de esta tarjeta.
      for (const { player } of myWaitingNotices()) dismissWait(player);
      pending.querySelectorAll('.pending-wait-row').forEach((row) => row.remove());
      dismiss.remove();
      const card = document.getElementById('jugadores-a-confirmar');
      card?.classList.remove('has-close');
      if (!pending.querySelector('li')) card?.remove();
    }
  };
  if (focusPending) requestAnimationFrame(() => {
    const box = document.getElementById('jugadores-a-confirmar');
    if (!box) return;
    box.scrollIntoView({ block: 'start' });
    box.focus();
  });
}

function renderTeams(id) {
  const m = matchById(id);
  if (!m) {
    if (!replaceView(`<div class="empty"><div class="big">🤷</div><p><b>No encontramos este partido.</b></p><p><a class="btn" href="#/">Volver al inicio</a></p></div>`)) return;
    return;
  }
  const main = playersOf(id);
  const ids = main.map((p) => p.id);
  const teams = orderTeamsByGoal(normalizeTeams(m.teams, ids), main);
  const balance = teamsBalance(teams);
  const taken = new Set([...teams.bib, ...teams.plain]);
  const free = main.filter((p) => !taken.has(p.id));
  const readOnly = !canAdd(m, actor().uid);
  const byId = new Map(main.map((p) => [p.id, p]));
  const slots = perTeamOf(m);
  const vestPath = 'M8.15 2.15H10.35C10.7 4 11.35 5.4 12 6.15C12.65 5.4 13.3 4 13.65 2.15H15.85C17.05 4.5 18.25 7.2 18.5 10.6C18.65 12.4 18.4 13.6 18.2 14.4V21.55H5.8V14.4C5.6 13.6 5.35 12.4 5.5 10.6C5.75 7.2 6.95 4.5 8.15 2.15Z';
  const vest = `<svg class="vest vest-bib" viewBox="0 0 24 24" aria-hidden="true"><path d="${vestPath}"/></svg>`;
  const shirt = `<svg class="vest vest-plain" viewBox="0 0 24 24" aria-hidden="true"><path d="${vestPath}"/></svg>`;
  const slotRows = (side, list) => {
    const count = Math.max(slots, list.length);
    const rows = [];
    for (let i = 0; i < count; i++) {
      const player = byId.get(list[i]);
      if (!player) {
        rows.push(`<li class="team-slot empty" data-slot-index="${i}">Libre</li>`);
        continue;
      }
      const other = side === 'bib' ? 'plain' : 'bib';
      const otherIcon = other === 'bib' ? vest : shirt;
      const otherLabel = other === 'bib' ? 'Pasar a con pechera' : 'Pasar a sin pechera';
      const goals = Number.isInteger(player.goals) && player.goals > 0 ? player.goals : 0;
      const goalBox = readOnly
        ? `<span class="goal-n" aria-label="Goles de ${esc(player.name)}">${goals}</span>`
        : `<span class="goal-box"><button type="button" data-goal="-1" aria-label="Restar un gol de ${esc(player.name)}">−</button><span class="goal-n" aria-label="Goles de ${esc(player.name)}">${goals}</span><button type="button" data-goal="1" aria-label="Sumar un gol de ${esc(player.name)}">+</button></span>`;
      const goalMark = player.inGoal === true
        ? '<span class="arco-tick" aria-hidden="true"><svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="7" fill="#0f7a3d"/><path d="M4.6 8.2 7 10.6 11.6 5.4" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></span>'
        : '';
      const goalIco = `<svg class="goal-ico" viewBox="0 0 64 64" aria-hidden="true"><path d="M18 16h30L44 38H16Z" fill="#e7f3ff"/><path d="M8 22 18 16v22L8 52M56 20 48 16v22l8 14" fill="#f4f9fd" stroke="#c5d8ea" stroke-width="1"/><g fill="none" stroke="#7eb6e6" stroke-width="1.2"><path d="M18 20.5h28M17.2 26h26.2M16.4 31.5h24.4M15.8 37h22"/><path d="M24 16.4v21.2M31 16.2v21.6M38 16v21.2M45 15.8v19.6"/><path d="M8 30h10M8 40h8M56 28H48M56 38h-8"/></g><path d="M8 22h48v30" fill="none" stroke="#8ea3b8" stroke-width="6.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 22h48v30" fill="none" stroke="#f8fbff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
      const arco = readOnly
        ? (player.inGoal === true ? `<span class="arco-mark on" aria-label="Fue al arco">${goalIco}${goalMark}</span>` : '')
        : `<button type="button" class="arco-btn${player.inGoal === true ? ' on' : ''}" data-arco aria-pressed="${player.inGoal === true ? 'true' : 'false'}" aria-label="${player.inGoal === true ? 'Ya fue al arco' : 'Marcar que fue al arco'}">${goalIco}${goalMark}</button>`;
      const tools = `<span class="team-tools"><button type="button" class="team-ico" data-assign="${other}" aria-label="${otherLabel} a ${esc(listedName(player))}">${otherIcon}</button><button type="button" class="team-x" data-assign="none" aria-label="Sacar a ${esc(listedName(player))} de este equipo">✕</button></span>`;
      const controls = `<span class="team-side">${goalBox}${tools}${arco}</span>`;
      const name = `<button type="button" class="team-name${suspendedClass(player)}" data-team-name="${esc(player.id)}" draggable="false">${suspendedName(player, listedName(player))}</button>`;
      rows.push(readOnly
        ? `<li class="team-row" data-team-player="${esc(player.id)}">${name}<span class="team-side">${goalBox}${arco}</span></li>`
        : `<li class="team-row" draggable="true" data-drag-player="${esc(player.id)}" data-team-player="${esc(player.id)}">${name}${controls}</li>`);
    }
    return rows.join('');
  };
  const freeRows = free.map((player) => {
    const name = `<button type="button" class="team-name${suspendedClass(player)}" data-team-name="${esc(player.id)}" draggable="false">${suspendedName(player, listedName(player))}</button>`;
    return readOnly
      ? `<li class="team-row" data-team-player="${esc(player.id)}">${name}</li>`
      : `<li class="team-row" draggable="true" data-drag-player="${esc(player.id)}" data-team-player="${esc(player.id)}">${name}<span class="team-tools"><button type="button" class="team-ico" data-assign="bib" aria-label="Con pechera para ${esc(listedName(player))}">${vest}</button><button type="button" class="team-ico" data-assign="plain" aria-label="Sin pechera para ${esc(listedName(player))}">${shirt}</button></span></li>`;
  }).join('');
  const when = `${capitalize(labelDate(m.date))} · ${m.time || '--:--'} hs`;
  const score = normalizeScore(m.score);
  const share = teamsMessage({ when, venue: placeOf(m), players: main.map((player) => ({ ...player, name: listedName(player) })), teams, score: m.score ? score : null, toConfirm: m.toConfirm === true });
  const scoreSide = (side, label, value) => {
    const icon = side === 'bib' ? vest : shirt;
    const n = `<strong id="score-${side}">${value}</strong>`;
    const title = `<span class="score-label">${icon}<span>${esc(label)}</span></span>`;
    if (readOnly) return `<div class="score-side">${title}${n}</div>`;
    return `<div class="score-side">${title}<div class="score-controls"><button type="button" class="score-btn" data-score="${side}" data-delta="-1" aria-label="Restar uno al marcador de ${esc(label)}">−</button>${n}<button type="button" class="score-btn" data-score="${side}" data-delta="1" aria-label="Sumar uno al marcador de ${esc(label)}">+</button></div></div>`;
  };
  const teamHeading = (side, title, count) => `${title} (<span id="team-${side}-count">${count}</span> ${count === 1 ? 'jugador' : 'jugadores'})`;
  if (!replaceView(`
    <section class="detail-head">
      <h1>Equipos</h1>
      <div class="when">${esc(when)} · ${esc(placeOf(m))}</div>
      ${readOnly ? '<p class="hint" id="teams-readonly">Solo lectura. No podés cambiar los equipos.</p>' : ''}
    </section>
    <div class="team-board" id="team-board">
      <a class="btn teams-landscape-back" id="teams-landscape-back" href="#/partido/${encodeURIComponent(m.id)}" aria-label="Volver al partido">←</a>
      <h2 class="tanteador" id="tanteador">TANTEADOR</h2>
      <div class="scoreboard" id="scoreboard" aria-label="Tanteador">
        ${scoreSide('bib', 'Con pechera', score.bib)}
        <span class="score-dash" aria-hidden="true">–</span>
        ${scoreSide('plain', 'Sin pechera', score.plain)}
      </div>
      ${balance.balanced ? '' : '<p class="team-warn" id="team-balance">Está desbalanceado</p>'}
      ${main.length ? '' : '<p class="empty-wait">No hay jugadores anotados.</p>'}
      <div class="team-columns">
        <section id="team-bib" data-drop-side="bib">
          <h2 class="section team-heading">${vest}${teamHeading('bib', 'CON PECHERA', balance.bib)}</h2>
          <p class="arco-left" id="arco-bib">Faltan ir al arco: ${goaliesLeft(teams.bib, teams.bib.filter((id) => byId.get(id)?.inGoal === true))}</p>
          <ul class="team-list">${slotRows('bib', teams.bib)}</ul>
        </section>
        <section id="team-plain" data-drop-side="plain">
          <h2 class="section team-heading">${shirt}${teamHeading('plain', 'SIN PECHERA', balance.plain)}</h2>
          <p class="arco-left" id="arco-plain">Faltan ir al arco: ${goaliesLeft(teams.plain, teams.plain.filter((id) => byId.get(id)?.inGoal === true))}</p>
          <ul class="team-list">${slotRows('plain', teams.plain)}</ul>
        </section>
      </div>
      <section id="team-unassigned" data-drop-side="none">
        <h2 class="section">Sin asignar</h2>
        ${free.length ? `<ul class="team-list">${freeRows}</ul>` : '<p class="empty-wait">Nadie</p>'}
      </section>
      <div class="team-actions">
        ${readOnly ? '' : '<button type="button" class="btn" id="btn-teams-shuffle">Armar equipos automáticamente</button><button type="button" class="btn" id="btn-teams-clear">Reset</button>'}
        <a class="btn nav-wide" id="btn-teams-wa" href="${esc(waHref('', share))}" target="_blank" rel="noopener">Compartir por WhatsApp</a>
      </div>
    </div>`)) return;
  const save = (next, msg) => run(app.store.setTeams(m.id, orderTeamsByGoal(normalizeTeams(next, ids), main), app.who), msg);
  if (!readOnly) bindScoreTap($('#scoreboard'), m.id);
  const assign = (playerId, side) => {
    const moved = movePlayer(teams, playerId, side, ids, slots);
    if (!moved.ok && moved.reason === 'full') {
      toast(moved.side === 'plain' ? 'Sin pechera está completo' : 'Con pechera está completo');
      return;
    }
    if (moved.ok) save(moved.teams);
  };
  let nameDragged = false;
  const openNamedPlayer = (e) => {
    const name = e.target.closest('[data-team-name]');
    if (!name) return false;
    if (nameDragged) { nameDragged = false; return true; }
    const player = app.players.find((item) => item.id === name.dataset.teamName);
    if (player) openPlayerMenu(m, player);
    return true;
  };
  if (!readOnly) {
    // v239: − y + cuentan solo con un toque. Deslizar el dedo para scrollear
    // la lista no suma ni resta goles (igual que el tanteador).
    bindTap($('#team-board'), '[data-goal]', (goal) => {
      const row = goal.closest('[data-drag-player]');
      if (!row) return;
      goalTapAt = Date.now();
      queueGoal(row.dataset.dragPlayer, Number(goal.dataset.goal));
    });
  }
  $('#team-board').onclick = (e) => {
    if (!readOnly) {
      const row = e.target.closest('[data-drag-player]');
      const goal = e.target.closest('[data-goal]');
      if (goal && row) return;
      const arco = e.target.closest('[data-arco]');
      if (arco && row) {
        run(app.store.setInGoal(row.dataset.dragPlayer, arco.getAttribute('aria-pressed') !== 'true'));
        return;
      }
      const btn = e.target.closest('[data-assign]');
      if (btn && row) {
        assign(row.dataset.dragPlayer, btn.dataset.assign);
        return;
      }
    }
    openNamedPlayer(e);
  };
  if (!readOnly) {
    let dragId = '';
    let pointer = null;
    const rated = () => main.map((player) => {
      const person = player.rosterId ? (app.roster || []).find((item) => item.id === player.rosterId) : null;
      return { id: player.id, level: person?.level ?? player.level, positions: Array.isArray(person?.positions) ? person.positions : [] };
    });
    const release = (playerId, hit) => {
      if (!playerId || !hit?.closest) return;
      const row = hit.closest('[data-drag-player]');
      const targetId = row?.dataset?.dragPlayer;
      const zone = hit.closest('[data-drop-side]');
      if (!(targetId && targetId !== playerId) && !zone) return;
      const dropped = targetId && targetId !== playerId
        ? dropPlayerOn(teams, playerId, { targetId, allowedIds: ids, cap: slots })
        : dropPlayerOn(teams, playerId, {
          side: zone.dataset.dropSide,
          index: hit.closest('[data-slot-index]') ? Number(hit.closest('[data-slot-index]').dataset.slotIndex) : null,
          allowedIds: ids,
          cap: slots,
        });
      if (!dropped) return;
      if (!dropped.ok && dropped.reason === 'full') {
        toast(dropped.side === 'plain' ? 'Sin pechera está completo' : 'Con pechera está completo');
        return;
      }
      if (dropped.ok) save(dropped.teams);
    };
    $('#team-board').addEventListener('dragstart', (e) => {
      const row = e.target.closest('[data-drag-player]');
      if (!row) return;
      dragId = row.dataset.dragPlayer;
      nameDragged = true;
      e.dataTransfer?.setData('text/plain', dragId);
    });
    $('#team-board').addEventListener('dragover', (e) => {
      if (e.target.closest('[data-drop-side]')) e.preventDefault();
    });
    $('#team-board').addEventListener('drop', (e) => {
      const zone = e.target.closest('[data-drop-side]');
      if (!zone) return;
      e.preventDefault();
      release(dragId || e.dataTransfer?.getData('text/plain'), e.target);
    });
    // v241: un arrastre empieza y termina con el mismo dedo, sin scroll en el
    // medio. Antes, deslizar desde un nombre para scrollear dejaba el arrastre
    // abierto (el navegador manda pointercancel, no pointerup) y el toque
    // siguiente, por ejemplo en el arco de otro jugador, los intercambiaba.
    const onScroll = () => { if (pointer) pointer.scrolled = true; };
    const dropPointer = () => {
      pointer = null;
      window.removeEventListener('scroll', onScroll, true);
    };
    $('#team-board').addEventListener('pointerdown', (e) => {
      dropPointer();
      const onName = !!e.target.closest('[data-team-name]');
      if (!onName && e.target.closest('button, a, label, input')) return;
      const row = e.target.closest('[data-drag-player]');
      if (!row) return;
      nameDragged = false;
      pointer = { id: row.dataset.dragPlayer, x: e.clientX, y: e.clientY, pointerId: e.pointerId, scrolled: false };
      // Con el dedo, si la pantalla se movió fue scroll. Con el mouse se puede arrastrar y scrollear a la vez.
      if (e.pointerType !== 'mouse') window.addEventListener('scroll', onScroll, true);
    });
    $('#team-board').addEventListener('pointercancel', dropPointer);
    $('#team-board').addEventListener('pointerup', (e) => {
      const start = pointer;
      dropPointer();
      const playerId = teamDragDrop(start, { x: e.clientX, y: e.clientY, pointerId: e.pointerId });
      if (!playerId) return;
      nameDragged = true;
      release(playerId, document.elementFromPoint(e.clientX, e.clientY));
    });
    $('#btn-teams-shuffle').onclick = async () => {
      if (!(await askConfirm('¿Seguro que querés rearmar los equipos automáticamente?'))) return;
      save(balanceTeams(rated(), { cap: slots }), 'Equipos armados');
    };
    $('#btn-teams-clear').onclick = async () => {
      if (!(await askConfirm('¿Seguro que querés resetear los equipos?', { danger: true }))) return;
      save(emptyTeams(), 'Equipos limpios');
    };
  }
}

function historyVenueState() {
  const options = historyVenueOptions(app.venues);
  const ids = options.map((item) => item.id);
  const picked = Array.isArray(app.historyVenues) ? app.historyVenues.filter((id) => ids.includes(id)) : null;
  const all = picked == null || (ids.length > 0 && ids.every((id) => picked.includes(id)));
  return { options, all, selected: all ? null : picked };
}

function dayMatches(date) {
  return knownMatches().filter((match) => match.date === date && match.cancelled !== true);
}
function dayBundle(date) {
  const matches = dayMatches(date);
  const players = (app.players || []).filter((player) => matches.some((match) => match.id === player.matchId));
  const staff = staffUsers(app.users);
  return { matches, players, staff, calc: dayCompensation(matches, players, staff) };
}
function savedCompensation(date) {
  return (app.compensations || []).find((row) => row.date === date || row.id === date) || null;
}
function showMatchCompensation(match) {
  if (!canAdd(match, actor().uid)) return false;
  const staff = staffUsers(app.users);
  if (!staff.length) return true;
  return matchStaff(match, staff).length > 1;
}
function canSeeDayCompensation(date) {
  const matches = dayMatches(date);
  if (!matches.some((match) => canAdd(match, actor().uid))) return false;
  const staff = staffUsers(app.users);
  if (!staff.length) return true;
  return compensationApplies(matches, staff);
}
function compensationDoc(date, body) {
  return {
    date,
    fingerprint: String(body?.fingerprint || ''),
    changed: body?.changed === true,
    computedAt: Number(body?.computedAt) || Date.now(),
    rows: (body?.rows || []).map((row) => ({
      uid: String(row.uid || ''),
      name: String(row.name || ''),
      collected: Number(row.collected) || 0,
      entitled: Number(row.entitled) || 0,
    })),
    transfers: (body?.transfers || []).map((transfer) => ({
      fromUid: String(transfer.fromUid || ''),
      fromName: String(transfer.fromName || ''),
      toUid: String(transfer.toUid || ''),
      toName: String(transfer.toName || ''),
      amount: Number(transfer.amount) || 0,
      doneAt: transfer.doneAt == null ? null : Number(transfer.doneAt),
      stale: transfer.stale === true,
      removed: transfer.removed === true,
    })),
  };
}
const compBusy = new Set();
function holdCompensation(doc) {
  app.compHeld = app.compHeld || {};
  const row = { id: doc.date, ...doc };
  app.compHeld[doc.date] = row;
  const rest = (app.compensations || []).filter((item) => item.date !== doc.date && item.id !== doc.date);
  app.compensations = [...rest, row];
}
function mergeHeldCompensations(list) {
  const held = app.compHeld || {};
  const out = [...(list || [])];
  for (const [date, doc] of Object.entries(held)) {
    const found = out.some((row) => row.date === date || row.id === date);
    if (found) delete held[date];
    else out.push(doc);
  }
  return out;
}
function compensationSaveError(error) {
  const code = String(error?.code || '');
  const message = String(error?.message || '');
  if (code === 'permission-denied' || code === 'permission_denied' || code.endsWith('/permission-denied') || /insufficient permissions/i.test(message)) {
    return 'No se pudo guardar el cálculo: faltan actualizar las reglas de Firebase.';
  }
  const detail = message.replace(/^FirebaseError:\s*/i, '').trim();
  return detail ? `No se pudo guardar el cálculo. ${detail}` : 'No se pudo guardar el cálculo.';
}
function refreshCompensation(date) {
  // Mostrar el cálculo guardado no escribe. Antes, cada render del historial
  // lo volvía a guardar si el fingerprint no coincidía.
  const saved = savedCompensation(date);
  if (!saved) return null;
  // v245 (pedido 12): si después de guardarlo cambió el día (por ejemplo, alguien
  // entró en «No jugó pero pagó»), se avisa y se ofrece Recalcular.
  if (!saved.fingerprint) return saved;
  const { matches, players, staff } = dayBundle(date);
  if (!matches.length) return saved;
  const now = compensationFingerprint(matches, players, staff);
  return now === saved.fingerprint ? saved : { ...saved, changed: true, stale: true };
}
function historyWithCompensation(matches) {
  const groups = [];
  for (const match of matches) {
    const last = groups[groups.length - 1];
    if (!last || last.date !== match.date) groups.push({ date: match.date, matches: [match] });
    else last.matches.push(match);
  }
  return groups.map((group) => `${compensationBlock(group.date)}${group.matches.map((item) => matchCard(item, { fullDate: true })).join('')}`).join('');
}
function compensationMakeLabel(date) {
  const when = compensationWhen(date);
  return when ? `Hacer cálculo de compensación del día ${when}` : 'Hacer cálculo de compensación del día';
}
function compensationHeadLabel(date, changed) {
  const when = compensationWhen(date);
  const base = when ? `Compensación del día ${when}` : 'Compensación del día';
  return changed ? `${base} · El cálculo cambió` : base;
}
function matchCompensationHtml(date) {
  if (!canSeeDayCompensation(date)) return '';
  const saved = refreshCompensation(date);
  const { calc } = dayBundle(date);
  if (!saved) return `<button type="button" class="btn block" id="btn-comp" data-comp-make="${esc(date)}"><span class="comp-label">${esc(compensationMakeLabel(date))}</span></button>`;
  return `<section id="comp-detail">${compensationDetail(saved, calc)}</section>`;
}
function compensationBlock(date) {
  if (!canSeeDayCompensation(date)) return '';
  const saved = refreshCompensation(date);
  if (!saved) return `<li class="comp-slot"><button type="button" class="btn block" data-comp-make="${esc(date)}"><span class="comp-label">${esc(compensationMakeLabel(date))}</span></button></li>`;
  const open = app.compOpen === date;
  const { calc } = dayBundle(date);
  const mark = open ? '▾' : '▸';
  return `<li class="comp-slot"><button type="button" class="btn block" data-comp-toggle="${esc(date)}" aria-expanded="${open ? 'true' : 'false'}"><span class="comp-label">${mark} ${esc(compensationHeadLabel(date, saved.changed))}</span></button>${open ? `<div id="comp-detail">${compensationDetail(saved, calc)}</div>` : ''}</li>`;
}
/** v294: lo pendiente de confirmar no entra en el cálculo. Una nota por organizador que tiene que confirmar. */
function compensationAwaitingHtml(calc) {
  const groups = calc?.awaiting || [];
  if (!groups.length) return '';
  return groups.map((group) => {
    const lines = group.items.map((item) => {
      const match = knownMatches().find((row) => row.id === item.matchId);
      const kind = item.kind === 'transfer' ? 'Transferencia' : item.kind === 'credit' ? 'Crédito' : 'Efectivo';
      return `<li>${playerNameHtml(app.players.find((row) => row.id === item.playerId), item.name)} · ${esc(match ? fmtWhen(match) : '')} · ${esc(kind)} ${esc(formatARS(item.amount))}</li>`;
    }).join('');
    return `<div class="comp-awaiting" data-comp-awaiting="${esc(group.uid)}"><p class="hint">Hay ${esc(formatARS(group.total))} pendientes de confirmar por ${esc(group.name)} (no incluidos)</p><ul class="pay-split-preview">${lines}</ul></div>`;
  }).join('');
}
function missingHoldText(item) {
  return item?.awaitingBy?.length ? ` · pendiente de confirmar por ${esc(item.awaitingBy.join(' y '))}` : '';
}
function compensationDetail(doc, calc) {
  const title = `<h3 class="comp-title" id="comp-title">${esc(compensationHeadLabel(doc.date, !!doc.changed))}</h3>`;
  const redo = doc.stale === true ? `<p><button type="button" class="btn" id="comp-redo" data-comp-make="${esc(doc.date)}">Recalcular</button></p>` : '';
  const notice = doc.changed ? `<p class="hint" id="comp-changed">El cálculo cambió</p>${redo}` : '';
  if (calc?.missing?.length) {
    const lines = calc.missing.map((item) => {
      const match = knownMatches().find((row) => row.id === item.matchId);
      return `<li>${playerNameHtml(app.players.find((row) => row.id === item.playerId), item.name)} · ${esc(match ? fmtWhen(match) : '')}${missingHoldText(item)}</li>`;
    }).join('');
    return `${title}${notice}<p class="hint">Falta indicar cómo pagan.</p><ul class="pay-split-preview" id="comp-missing">${lines}</ul>${compensationAwaitingHtml(calc)}`;
  }
  const rows = (doc.rows || []).map((row) => `<li><b>${orgNameHtml(row.name, row.uid)}</b> cobró ${esc(formatARS(row.collected))} · le corresponden ${esc(formatARS(row.entitled))}</li>`).join('');
  const moves = (doc.transfers || []).map((transfer) => {
    const note = transfer.removed ? ' · ya no corresponde' : (transfer.stale ? ' · cambió' : '');
    const done = transfer.doneAt ? ` · Transferido ${esc(numericDate(todayISO(new Date(transfer.doneAt))))}` : '';
    const label = `${transfer.fromName} le pasa ${formatARS(transfer.amount)} a ${transfer.toName}`;
    const button = transfer.doneAt || transfer.removed ? '' : `<button type="button" class="btn" data-comp-done="${esc(transfer.fromUid)}|${esc(transfer.toUid)}" data-comp-date="${esc(doc.date)}">Transferido</button>`;
    return `<li class="comp-transfer"><span>${orgTextHtml(label, [{ name: transfer.fromName, uid: transfer.fromUid }, { name: transfer.toName, uid: transfer.toUid }])}${done}${esc(note)}</span>${button}</li>`;
  }).join('');
  const empty = moves ? '' : '<p class="hint">Nadie le tiene que pasar plata a otro.</p>';
  return `${title}${notice}<ul class="pay-split-preview" id="comp-rows">${rows}</ul>${moves ? `<ul class="comp-moves" id="comp-transfers">${moves}</ul>` : empty}${compensationAwaitingHtml(calc)}`;
}
async function runCompensation(date) {
  const { matches, players, staff, calc } = dayBundle(date);
  if (calc.missing.length) {
    const lines = calc.missing.map((item) => {
      const match = matches.find((row) => row.id === item.matchId);
      return `<li>${playerNameHtml(players.find((row) => row.id === item.playerId), item.name)} · ${esc(match ? fmtWhen(match) : item.matchId)}${missingHoldText(item)}</li>`;
    }).join('');
    openSheet(`<h3>Falta indicar cómo pagan</h3><p class="hint">Antes del cálculo, cada jugador tiene que tener efectivo, transferencia, crédito, transfiere después o juega gratis. Un pago pendiente de confirmar todavía no cuenta.</p><ul class="pay-split-preview" id="comp-missing">${lines}</ul>${compensationAwaitingHtml(calc)}<div class="sheet-actions"><button type="button" class="btn" data-close>Cerrar</button></div>`);
    return;
  }
  const saved = savedCompensation(date);
  const fingerprint = compensationFingerprint(matches, players, staff);
  const doc = compensationDoc(date, {
    fingerprint,
    changed: !!(saved && saved.fingerprint && saved.fingerprint !== fingerprint),
    computedAt: Date.now(),
    rows: calc.rows,
    transfers: reconcileTransfers(saved?.transfers, calc.transfers),
  });
  holdCompensation(doc);
  app.compOpen = date;
  render();
  try {
    await app.store.saveCompensation(date, doc);
  } catch (error) {
    holdCompensation(doc);
    render();
    await askNotice(compensationSaveError(error));
  }
}
async function markCompensationPaid(date, key) {
  const saved = savedCompensation(date);
  if (!saved) return;
  const [fromUid, toUid] = String(key || '').split('|');
  const transfers = (saved.transfers || []).map((transfer) => transfer.fromUid === fromUid && transfer.toUid === toUid ? { ...transfer, doneAt: Date.now(), stale: false, removed: false } : transfer);
  const move = transfers.find((transfer) => transfer.fromUid === fromUid && transfer.toUid === toUid);
  await app.store.saveCompensation(date, compensationDoc(date, { ...saved, transfers }));
  const match = dayMatches(date)[0];
  if (move && match) {
    await app.store.logCompensation(match, {
      type: 'compensación',
      method: 'transferencia',
      amount: move.amount,
      paidTo: move.toName,
      detail: `${move.fromName} le pasó ${formatARS(move.amount)} a ${move.toName}`,
    });
  }
}
function bindCompensation(root) {
  if (!root) return;
  root.querySelectorAll('[data-comp-make]').forEach((btn) => { btn.onclick = () => runCompensation(btn.dataset.compMake); });
  root.querySelectorAll('[data-comp-toggle]').forEach((btn) => {
    btn.onclick = () => {
      app.compOpen = app.compOpen === btn.dataset.compToggle ? '' : btn.dataset.compToggle;
      render();
    };
  });
  root.querySelectorAll('[data-comp-done]').forEach((btn) => { btn.onclick = () => markCompensationPaid(btn.dataset.compDate, btn.dataset.compDone); });
}

function renderHistory() {
  const filter = app.historyFilter || {};
  const caption = app.historyMeta?.caption || '';
  const active = !!(filter.day || filter.from || filter.to);
  const venues = historyVenueState();
  const debtOn = app.historyDebtors === true;
  let past = filterHistoryByVenues(app.history || [], venues.all ? null : venues.selected);
  const rosterWait = app.store?.mode === 'firebase' && past.length > 0 && historyShown(past).length < past.length;
  past = historyShown(past);
  if (debtOn) {
    const matches = knownMatches();
    const organizer = { uid: actor().uid, name: actor().name };
    const prices = livePrices();
    past = past.filter((match) => organizerMatchDebt({ match, players: app.players, roster: app.roster, matches, prices, organizer, ...rosterGate() }).total > 0);
  }
  // v325: con «Partidos con deudores» la lista queda corta y la carga automática sigue trayendo páginas
  // (y los jugadores de cada una): mientras eso pasa no se muestra «Cargando jugadores…» ni «Cargar más»,
  // y tampoco «Nada en ese filtro.» hasta que ya no quede nada por cargar.
  const debtPending = debtOn && !app.historyError && (rosterWait || app.historyHasMore === true || app.historyLoading === true);
  const venueNarrow = !venues.all;
  const filtering = active || venueNarrow || debtOn;
  const emptyLead = venueNarrow && !(venues.selected || []).length
    ? 'Elegí una sede o Todas.'
    : (filtering ? 'Nada en ese filtro.' : 'Todavía no hay partidos pasados.');
  // v318: barra fija con «Filtros» (fechas y sede van al modal) y chips rápidos a la derecha.
  const filterCount = (active ? 1 : 0) + (venueNarrow ? 1 : 0);
  const bar = '<div class="history-stick" id="hist-stick">'
    + '<div class="roster-filterbar history-filterbar" id="hist-filterbar" role="toolbar" aria-label="Filtros del historial">'
    + '<button type="button" class="btn chip filters-btn' + (filterCount ? ' on' : '') + '" id="hist-filters-open" aria-haspopup="dialog">' + ICON.sliders + '<span id="hist-filters-label">Filtros' + (filterCount ? ' (' + filterCount + ')' : '') + '</span></button>'
    + '<div class="history-quick" id="hist-quick" role="group" aria-label="Filtros rápidos del historial">'
    + '<button type="button" class="btn chip' + (debtOn ? ' on' : '') + '" id="hist-debtors" aria-pressed="' + (debtOn ? 'true' : 'false') + '">Partidos con deudores</button>'
    + '</div></div></div>';
  // v318: sin los textos por defecto; solo queda el aviso de la fecha o el rango elegido.
  const mode = app.historyMeta?.mode;
  const showCaption = !!caption && (mode === 'day' || mode === 'range');
  if (!replaceView([
    '<h2 class="section">Historial de partidos</h2>',
    bar,
    venueNarrow && !(venues.selected || []).length ? '<p class="hint" id="hist-venue-empty">Elegí una sede o Todas para ver los partidos.</p>' : '',
    showCaption ? '<p class="hint" id="hist-caption">' + esc(caption) + '</p>' : '',
    app.historyError ? '<div class="banner error" id="hist-error">' + esc(app.historyError) + '</div>' : '',
    app.rosterError ? '<div class="banner error" id="roster-error">' + esc(app.rosterError) + '</div>' : '',
    past.length ? '<ul class="match-list" id="list-history">' + historyWithCompensation(past) + '</ul>' : ((rosterWait || debtPending) ? '' : (app.historyReady === false ? loadingHtml('hist-wait') : [
      '<div class="empty" id="list-history"><div class="big">📅</div><p><b>' + esc(emptyLead) + '</b></p>',
      '<p class="small">' + (active ? 'Limpiar vuelve a los últimos 30.' : 'Cuando pase el día, el partido sale de Próximos partidos y queda acá.') + '</p></div>'].join(''))),
    rosterWait && !debtOn ? '<p class="hint" id="hist-loading">Cargando jugadores…</p>' : '',
    app.historyHasMore && !debtOn ? '<button type="button" class="btn block" id="hist-more"' + (app.historyLoading ? ' disabled' : '') + '>' + (app.historyLoading ? 'Cargando…' : 'Cargar más') + '</button>' : '',
  ].join('\n'))) return;
  $('#hist-filters-open').onclick = () => openHistoryFiltersSheet();
  bindCompensation($('#list-history'));
  const more = $('#hist-more');
  if (more) more.onclick = () => app.store.loadMoreHistory?.();
  if (!app.historyScrollBound) {
    app.historyScrollBound = true;
    window.addEventListener('scroll', () => historyNearEnd(), { passive: true });
  }
  requestAnimationFrame(() => historyNearEnd());
  const quick = $('#hist-quick');
  if (quick) quick.onclick = (e) => {
    if (!e.target.closest('#hist-debtors')) return;
    app.historyDebtors = !app.historyDebtors;
    renderHistory();
  };
}

/** v318: modal «Filtros» de Historial: Una fecha, Desde, Hasta y Sede. */
function historyFiltersSheetHtml() {
  const filter = app.historyFilter || {};
  const venues = historyVenueState();
  const venueChip = (id, label, on) => '<button type="button" class="btn chip' + (on ? ' on' : '') + '" data-venue="' + esc(id) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(label) + '</button>';
  return [
    '<form id="history-filter" class="history-filter" novalidate>',
    '<h3>Filtros</h3>',
    '<label class="field"><span>Una fecha</span><input type="date" id="hist-day" value="' + esc(filter.day || '') + '"></label>',
    '<div class="row">',
    '<label class="field"><span>Desde</span><input type="date" id="hist-from" value="' + esc(filter.from || '') + '"></label>',
    '<label class="field"><span>Hasta</span><input type="date" id="hist-to" value="' + esc(filter.to || '') + '"></label>',
    '</div>',
    '<div class="field" id="hist-venue-field"><span>Sede</span>',
    '<div class="chips history-venues" id="hist-venues" role="group" aria-label="Sedes">',
    venueChip('all', 'Todas', venues.all),
    venues.options.map((venue) => venueChip(venue.id, venue.name, !venues.all && (venues.selected || []).includes(venue.id))).join(''),
    '</div></div>',
    '<div class="sheet-actions"><button type="button" class="btn" id="hist-clear">Limpiar filtros</button><button type="submit" class="btn primary" id="hist-apply">Aplicar</button></div>',
    '</form>',
  ].join('\n');
}

function openHistoryFiltersSheet() {
  // Las sedes se eligen en borrador y se aplican con «Aplicar».
  let draft = Array.isArray(app.historyVenues) ? [...app.historyVenues] : null;
  openSheet(historyFiltersSheetHtml());
  const form = $('#history-filter');
  if (!form) return;
  const draftState = () => {
    const options = historyVenueOptions(app.venues);
    const ids = options.map((item) => item.id);
    const picked = Array.isArray(draft) ? draft.filter((id) => ids.includes(id)) : null;
    const all = picked == null || (ids.length > 0 && ids.every((id) => picked.includes(id)));
    return { options, all, selected: all ? [] : picked };
  };
  const paintVenues = () => {
    const now = draftState();
    form.querySelectorAll('[data-venue]').forEach((btn) => {
      const id = btn.dataset.venue;
      const on = id === 'all' ? now.all : (!now.all && now.selected.includes(id));
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  };
  const venueBox = $('#hist-venues');
  if (venueBox) venueBox.onclick = (e) => {
    const btn = e.target.closest('[data-venue]');
    if (!btn) return;
    const id = btn.dataset.venue;
    const now = draftState();
    if (id === 'all') draft = null;
    else if (now.all) draft = [id];
    else {
      const set = new Set(now.selected || []);
      if (set.has(id)) set.delete(id);
      else set.add(id);
      const ids = now.options.map((item) => item.id);
      if (!set.size) draft = [];
      else if (ids.length && ids.every((item) => set.has(item))) draft = null;
      else draft = [...set];
    }
    paintVenues();
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    const day = $('#hist-day').value;
    const from = $('#hist-from').value;
    const to = $('#hist-to').value;
    const next = day ? { day } : ((from || to) ? { from, to } : null);
    app.historyVenues = draft;
    closeSheet();
    app.historyFilter = next;
    app.store.setHistoryFilter(next);
    if (route().name === 'history') renderHistory();
  };
  $('#hist-clear').onclick = () => {
    app.historyVenues = null;
    closeSheet();
    app.historyFilter = null;
    app.store.setHistoryFilter(null);
    if (route().name === 'history') renderHistory();
  };
}

function detailPlaceLine(m) {
  const court = courtLabel(m);
  const format = `F${perTeamOf(m)}`;
  const venue = placeOf(m);
  const bits = [];
  if (court) bits.push(`<span id="match-court">${esc(court)}</span>`);
  if (format) bits.push(esc(format));
  if (venue) bits.push(esc(venue));
  return bits.join(' - ');
}

function playerCountLabel(n) {
  return `${n} ${n === 1 ? 'jugador' : 'jugadores'}`;
}

function matchFactLines(players, mainPlayers, who, capacity) {
  const sum = confirmSummary(mainPlayers);
  const mine = organizerReceipts(players, who);
  return {
    confirm: `Confirmados: ${sum.si} - No juegan: ${sum.no} - Sin respuesta: ${sum.pending} - Sin enviar: ${sum.unsent}`,
    added: mineAddedLabel(mainPlayers, who, capacity),
    cash: `Me dieron en efectivo: ${formatARS(mine.cash)} (${playerCountLabel(mine.cashPlayers)})`,
    transfer: `Me transfirieron: ${formatARS(mine.transfer)} (${playerCountLabel(mine.transferPlayers)})`,
  };
}

function usualPhone(player) {
  const view = withAgendaPhone(player);
  const raw = String(view?.phone || '').trim();
  if (!raw) return '';
  const parsed = normalizePhone(raw);
  return parsed.ok ? parsed.wa : '';
}

function usualSection(m) {
  const rows = usualPlayers({
    match: m,
    matches: knownMatches(),
    players: app.players,
    roster: app.roster,
    today: todayISO(),
    who: actor(),
  });
  if (!rows.length) return '';
  const items = rows.map((row) => {
    const phone = usualPhone(row.sample);
    const wa = phone
      ? `<a class="wa-btn" href="${esc(waSendUrl({ phone, text: '' }))}" target="_blank" rel="noopener" aria-label="WhatsApp a ${esc(row.name)}">${ICON.wa}</a>`
      : '';
    const times = `${row.count} ${row.count === 1 ? 'partido' : 'partidos'}`;
    return `<li class="slot usual-row" data-usual="${esc(row.key)}"><div class="who"><div class="name${suspendedClass(row.sample)}">${suspendedName(row.sample, row.name)}</div><div class="sub"><span>${esc(times)}</span></div></div>${wa}</li>`;
  }).join('');
  return `<h2 class="section" id="usual-title">Suelen anotarse para jugar este día y hora:</h2><ul class="slots" id="usual-list">${items}</ul>`;
}

/** Próximos, o los últimos 7 días del historial. El más reciente primero en el pasado. */
function detailSwitchRows(match) {
  const all = knownMatches();
  if (matchAlreadyPlayed(match)) {
    const from = addDays(todayISO(), -7);
    return pastMatches(all).filter((item) => item.date >= from);
  }
  return currentMatches(all);
}

/** Hay otro partido de esa lista, y este está en ella. */
function canSwitchMatch(match) {
  const rows = detailSwitchRows(match);
  if (!match?.id || !rows.some((item) => item.id === match.id)) return false;
  return rows.length > 1;
}

function matchSwitchOption(item) {
  const label = matchSwitchLabel(item.date, item.time, courtMark(item));
  const venue = String(placeOf(item) || '').trim();
  return venue ? `${label} · ${venue}` : label;
}

function openMatchSwitch(current) {
  const rows = detailSwitchRows(current);
  const items = rows.map((item) => {
    const on = item.id === current.id;
    return `<button type="button" class="btn${on ? ' primary' : ''}" data-match-switch="${esc(item.id)}"${on ? ' aria-current="true"' : ''}>${esc(matchSwitchOption(item))}</button>`;
  }).join('');
  openSheet(`<div class="menu" id="match-switch-list">${items}<button type="button" class="btn ghost" data-close>Cancelar</button></div>`);
  const list = $('#match-switch-list');
  if (!list) return;
  list.onclick = (event) => {
    const btn = event.target.closest('[data-match-switch]');
    if (!btn) return;
    const id = btn.dataset.matchSwitch;
    closeSheet();
    if (id && id !== current.id) location.hash = `#/partido/${encodeURIComponent(id)}`;
  };
}

// v315: al abrir un partido, si matches.playerCount no coincide con los titulares reales se corrige solo,
// para que Autoservicio vea el cupo verdadero. Una vez por desfasaje, con datos del servidor y ya cargados.
const playerCountRepairTried = new Set();
const playerCountRepairBusy = new Set();
let playerCountRepairTimer = null;
// v336: corrige en segundo plano los contadores de los próximos partidos (los que dejaron mal versiones viejas).
var countHeal;
function scheduleCountHeal() {
  countHeal ||= { timer: 0, busy: false, tried: new Set(), seen: null };
  if (countHeal.busy || countHeal.timer || countHeal.tried.size >= 20) return;
  if (countHeal.seen && countHeal.seen[0] === app.matches && countHeal.seen[1] === app.players) return;
  if (!app.session?.user || app.guestPlayer || app.store?.mode !== 'firebase') return;
  countHeal.timer = setTimeout(async () => {
    countHeal.timer = 0;
    if (!app.session?.user || app.guestPlayer || app.playersReady !== true || app.fromCache === true || app.pendingWrites === true || app.store.serverOk !== true) return;
    const who = actor();
    if (!who.uid) return;
    countHeal.seen = [app.matches, app.players];
    const rows = app.store.state?.players || [];
    // Con la escucha llena o vacía no se compara: podría faltar gente.
    if (!rows.length || (app.store._buckets?.players?.narrow?.length || 0) >= 400) return;
    const today = todayISO();
    const byMatch = new Map();
    for (const p of rows) {
      if (!byMatch.has(p.matchId)) byMatch.set(p.matchId, []);
      byMatch.get(p.matchId).push(p);
    }
    countHeal.busy = true;
    try {
      for (const m of app.matches || []) {
        if (!m?.id || m.cancelled === true || String(m.date || '') < today) continue;
        if (!(isAdminUser() || canAdd(m, who.uid))) continue;
        const fix = countRepairPatch(m, byMatch.get(m.id) || []);
        if (!fix) continue;
        const key = m.id + '|' + m.playerCount + '|' + m.waitCount + '|' + JSON.stringify(fix);
        if (countHeal.tried.has(key)) continue;
        if (countHeal.tried.size >= 20) break;
        countHeal.tried.add(key);
        try { await app.store.repairPlayerCount(m.id); } catch (e) { console.warn('playerCount', e?.code || 'sin-codigo'); }
      }
    } finally { countHeal.busy = false; }
  }, 2500);
}
function schedulePlayerCountRepair(m) {
  if (!m || !m.id) return;
  if (!app.session?.user || app.guestPlayer) return;
  if (typeof app.store?.repairPlayerCount !== 'function') return;
  if (app.playersReady !== true || app.fromCache === true || app.pendingWrites === true) return;
  if (app.store.mode === 'firebase' && app.store.serverOk !== true) return;
  if (pastRosterPending(m)) return;
  const who = actor();
  if (!who.uid || !(isAdminUser() || canAdd(m, who.uid))) return;
  const real = app.players.filter((p) => p.matchId === m.id && occupiesSpot(p)).length;
  if (Number.isInteger(m.playerCount) && m.playerCount === real) return;
  const key = `${m.id}|${Number.isInteger(m.playerCount) ? m.playerCount : 'sin'}|${real}`;
  if (playerCountRepairTried.has(key) || playerCountRepairBusy.has(m.id)) return;
  clearTimeout(playerCountRepairTimer);
  playerCountRepairTimer = setTimeout(() => {
    const current = route();
    if (current.name !== 'match' || current.id !== m.id) return;
    if (!app.session?.user || app.guestPlayer || app.playersReady !== true || app.fromCache === true || app.pendingWrites === true) return;
    const fresh = matchById(m.id);
    if (!fresh || pastRosterPending(fresh)) return;
    const nowReal = app.players.filter((p) => p.matchId === m.id && occupiesSpot(p)).length;
    if (Number.isInteger(fresh.playerCount) && fresh.playerCount === nowReal) return;
    const nowKey = `${m.id}|${Number.isInteger(fresh.playerCount) ? fresh.playerCount : 'sin'}|${nowReal}`;
    if (playerCountRepairTried.has(nowKey) || playerCountRepairBusy.has(m.id)) return;
    playerCountRepairTried.add(nowKey);
    playerCountRepairBusy.add(m.id);
    Promise.resolve(app.store.repairPlayerCount(m.id))
      .catch((e) => console.warn('playerCount', e))
      .finally(() => playerCountRepairBusy.delete(m.id));
  }, 800);
}

function renderMatch(id) {
  const m = matchById(id);
  if (!m) {
    if (app.matchMiss[id] === 'denied') {
      replaceView(`<div class="empty" id="match-denied"><div class="big">🔒</div><p><b>No se pudo abrir este partido.</b></p><p class="small">${esc(isAdminUser() ? RULES_MSG : DB_GENERIC)}</p><p><a class="btn" href="#/historial">Volver al historial</a></p></div>`);
      return;
    }
    if (app.matchMiss[id] !== 'done') {
      if (app.matchMiss[id] !== 'loading') {
        app.matchMiss[id] = 'loading';
        Promise.resolve(app.store.ensureMatch?.(id)).then((result) => {
          app.matchMiss[id] = result === 'denied' ? 'denied' : 'done';
          if (result === 'denied' || result === 'hidden') {
            if (result === 'denied' && isAdminUser()) showError(RULES_MSG);
            const current = route();
            if ((current.name === 'match' || current.name === 'teams') && current.id === id) {
              history.replaceState(null, '', `${location.pathname}${location.search}#/`);
              render();
            }
            return;
          }
          const current = route();
          if (current.name === 'match' && current.id === id) render();
        });
      }
      replaceView(`<div class="empty" id="match-missing"><div class="big">⚽</div><p><b>Buscando el partido…</b></p></div>`);
      return;
    }
    replaceView(`<div class="empty"><div class="big">🤷</div><p><b>No encontramos este partido.</b></p><p class="small">Puede que lo hayan borrado.</p><p><a class="btn" href="#/">Volver al inicio</a></p></div>`);
    return;
  }
  if (pastRosterPending(m)) {
    replaceView(`<div class="empty" id="match-roster-loading"><div class="big">⚽</div><p><b>Cargando jugadores…</b></p></div>`);
    return;
  }
  const everyone = playersOf(id);
  schedulePlayerCountRepair(m);
  const ps = everyone;
  const cap = capOf(m);
  const who = actor();
  const readOnly = !canAdd(m, who.uid);
  const block = addBlock(m);
  const slots = [];
  const prevDebtIndex = previousDebtIndexFor(m);
  for (let i = 0; i < Math.max(cap, everyone.length); i++) {
    const p = ps[i];
    if (!p) {
      slots.push(readOnly || block
        ? `<li><div class="slot free"><span class="n">${i + 1}</span><span>Lugar libre</span></div></li>`
        : `<li><button type="button" class="slot free" data-free="${i}"><span class="n">${i + 1}</span><span>Lugar libre · tocá para anotar</span></button></li>`);
      continue;
    }
    const payText = paymentStatusText(p);
    const prevDebt = previousDebtCardHtml(p, prevDebtIndex);
    slots.push(`
      <li class="slot ${i >= cap ? 'extra' : ''}${inviteClass(p)}${app.revealPlayerId === p.id ? ' just-added' : ''}" data-player="${esc(p.id)}">
        <span class="n">${i + 1}</span>
        <div class="who" data-profile="${esc(p.id)}">
          ${nameRow(p)}
          <div class="sub">${phoneSub(p)}
            ${friendTag(p)}${addedTag(p)}${signedUpTag(p)}${confirmTag(p, { buttons: !readOnly })}${i >= cap ? '<span class="tag">Excede el cupo</span>' : ''}</div>
          ${payMarkup(p)}
          ${promoBadge(p)}
        </div>
        ${slotSide(p, m, readOnly, payText)}
        ${prevDebt}
      </li>`);
  }
  const full = everyone.length >= cap;
  const facts = matchFactLines(app.players.filter((p) => p.matchId === id), everyone, who, cap);
  const assigned = normalizeTeams(m.teams, everyone.map((p) => p.id));
  const teamCount = assigned.bib.length + assigned.plain.length;
  const signed = everyone.length + waitingOf(id).length + noPlayOf(id).length;
  const canEdit = canEditMatch(m, who.uid);
  const notesText = String(m.notes || '').trim();
  const hour = shortHour(m.time) || '--:--';
  const priceText = formatARS(priceOfMatch(m, livePrices()));
  const switchLabel = matchTitleLabel(m.date);
  const switchable = canSwitchMatch(m);
  const title = switchable
    ? `<button type="button" class="match-switch" id="match-date" aria-haspopup="dialog">${esc(switchLabel)}<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`
    : `<h1 id="match-date">${esc(switchLabel)}</h1>`;
  const rel = relativeLabel(m.date);
  const notesBtn = canEdit ? '<button type="button" class="btn" id="btn-notes">Notas</button>' : '';
  const notesBody = notesText ? `<p class="match-notes-text">${esc(m.notes)}</p>` : '';
  const notesBlock = (notesBtn || notesBody)
    ? `<div class="match-notes" id="match-notes">${notesBody}${notesBtn}</div>`
    : '';
  if (!replaceView(`
    <section class="detail-head">
      ${title}
      <div class="when" id="match-when">${rel ? `<span class="badge">${esc(rel)}</span>` : ''}${m.cancelled ? '<span class="badge bad">Cancelado</span>' : ''}<span class="match-hour">${esc(hour)} <span class="match-price-bit">(<span id="match-price">${esc(priceText)}</span>)</span></span>${m.toConfirm === true && !m.cancelled ? '<span class="badge to-confirm" id="match-to-confirm-badge">A confirmar</span>' : ''}</div>
      <p class="hint" id="match-place">${detailPlaceLine(m)}</p>
      ${matchOrganizersLineHtml(m, { tag: 'p', cls: 'hint match-organizers', id: 'match-organizers' })}
      ${m.note ? `<div class="note">📝 ${esc(m.note)}</div>` : ''}
      ${m.cancelled ? '<p class="match-cancelled" id="match-cancelled">Partido cancelado. No se mandan recordatorios ni se puede confirmar.</p>' : ''}
      ${notesBlock}
      <div class="meta"><strong id="slot-count">${everyone.length}/${cap}</strong><div class="bar"><i style="width:${Math.min(100, (everyone.length / cap) * 100)}%"></i></div><span class="muted small">${full ? '¡Completo!' : `Faltan ${cap - everyone.length}`}</span></div>
      <div class="confirm-sum" id="confirm-sum">${esc(facts.confirm)}</div>
      <div class="mine-line" id="mine-added">${esc(facts.added)}</div>
      <div class="mine-line" id="mine-cash">${esc(facts.cash)}</div>
      <div class="mine-line" id="mine-transfer">${esc(facts.transfer)}</div>
      <div class="mine-line" id="day-cash">Total efectivo del día: ${esc(formatARS(organizerDayCash(app.players, knownMatches(), m.date, who)))}</div>
      <div class="detail-tools">
        <button class="btn" id="btn-copy">${ICON.copy}Copiar lista</button>
        ${canEdit ? `<button class="btn" id="btn-edit-match">${ICON.edit}Editar</button>` : ''}
        ${canDelete(m, who.uid) && signed === 0 ? `<button class="btn danger" id="btn-del-match">${ICON.trash}Borrar</button>` : ''}
      </div>
      ${canEdit && m.cancelled ? '<button type="button" class="btn block" id="btn-reactivate-match">Reactivar partido</button>' : ''}
      <button type="button" class="btn block" id="btn-teams">Equipos${teamCount ? ` · ${assigned.bib.length}-${assigned.plain.length}` : ''}</button>
    </section>
    ${readOnly ? '<p class="hint" id="match-readonly">Solo lectura. No podés anotar ni cambiar este partido.</p>' : ''}
    ${reminderBanners([m])}
    ${readOnly || m.cancelled ? '' : '<button type="button" class="btn block remind-open" id="btn-remind">Enviar recordatorios</button>'}
    ${!readOnly && !m.cancelled && simultaneousMatches(m).length ? '<button type="button" class="btn block swap-open" id="btn-swap">⇄ Intercambiar jugadores</button>' : ''}
    ${!readOnly && !m.cancelled && moveDestinationsFor(m).length ? '<button type="button" class="btn block move-open" id="btn-move-other">Mover jugadores a otro partido</button>' : ''}
    <h2 class="section">Jugadores</h2>
    <ul class="slots" id="slots">${slots.join('')}</ul>
    ${waitingSection(m, everyone.length >= cap, readOnly)}
    ${noPlaySection(m, readOnly)}
    ${usualSection(m)}
    ${canEdit && !m.cancelled && !matchAlreadyPlayed(m) ? '<button type="button" class="btn danger solid block" id="btn-cancel-match">Cancelar partido</button>' : ''}
    ${showMatchCompensation(m) ? matchCompensationHtml(m.date) : ''}
    <div class="actionbar"><div class="actionbar-inner match-actions">
      <button type="button" class="btn share-btn" id="btn-share" aria-label="Compartir lista">${ICON.share}</button>
      ${readOnly ? '' : `<button type="button" class="btn add-choice" id="btn-add-wait" ${block ? 'disabled' : ''}>${block ? esc(block) : 'Anotar en lista de espera'}</button>
      <button type="button" class="btn primary add-choice" id="btn-add-player" ${block ? 'disabled' : ''}>${block ? esc(block) : `${ICON.plus}Agregar jugador`}</button>`}
    </div></div>`)) return;

  if ($('#btn-remind')) $('#btn-remind').onclick = () => openReminders(m);
  if ($('#btn-swap')) $('#btn-swap').onclick = () => {
    const others = simultaneousMatches(m);
    if (others.length === 1) openSwapSheet(m.id, others[0].id);
    else if (others.length > 1) openSwapChooser(m, others);
  };
  if ($('#btn-move-other')) $('#btn-move-other').onclick = () => openMoveSheet(m.id);
  bindReminderBanners();
  bindCompensation($('#view'));
  if ($('#btn-add-player')) $('#btn-add-player').onclick = (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (!block) openAddPlayer(m);
  };
  if ($('#btn-add-wait')) $('#btn-add-wait').onclick = (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (!block) openAddPlayer(m, { waiting: true });
  };
  const onRow = (e) => {
    const accept = e.target.closest('[data-accept]');
    if (accept) {
      const player = app.players.find((p) => p.id === accept.dataset.accept);
      if (player) confirmPlayerPlace(player, 'Lugar confirmado');
      return true;
    }
    const reject = e.target.closest('[data-reject]');
    if (reject) {
      rejectPendingSpot(app.players.find((p) => p.id === reject.dataset.reject));
      return true;
    }
    const promote = e.target.closest('[data-promote]');
    if (promote) {
      promoteToMatch(m, app.players.find((p) => p.id === promote.dataset.promote), promote.disabled);
      return true;
    }
    return false;
  };
  const noPlayAdd = $('#no-play-add');
  if (noPlayAdd) noPlayAdd.onclick = () => openNoPlayAdd(m);
  const noPlayList = $('#no-play-list');
  if (noPlayList) noPlayList.onclick = (e) => {
    if (claimActionBarTap(e, m)) return;
    const back = e.target.closest('[data-no-play-back]');
    if (back) return restoreNoPlay(m, app.players.find((p) => p.id === back.dataset.noPlayBack));
    const menu = e.target.closest('[data-menu]');
    if (menu) return openPlayerMenu(m, app.players.find((p) => p.id === menu.dataset.menu));
    const whoBtn = e.target.closest('[data-profile]');
    if (whoBtn) return openPlayerProfile(app.players.find((p) => p.id === whoBtn.dataset.profile), m.id);
  };
  $('#wait-list').onchange = (e) => {
    const box = e.target.closest('input[data-auto-drop]');
    if (!box) return;
    const waitPlayer = app.players.find((item) => item.id === box.dataset.autoDrop);
    if (!waitPlayer || !canAdd(m, actor().uid)) return;
    const nextIds = toggleAutoDropId(waitPlayer.autoDropPlayerIds, box.dataset.dropTarget, box.checked);
    run(app.store.setAutoDropTargets(waitPlayer.id, nextIds));
  };
  $('#wait-list').onclick = (e) => {
    if (e.target.closest('.auto-drop-box')) return;
    if (claimActionBarTap(e, m)) return;
    if (onRow(e)) return;
    const up = e.target.closest('[data-wait-up]');
    if (up) return moveWait(m.id, up.dataset.waitUp, -1, up.disabled);
    const down = e.target.closest('[data-wait-down]');
    if (down) return moveWait(m.id, down.dataset.waitDown, 1, down.disabled);
    const menu = e.target.closest('[data-menu]');
    if (menu) return openPlayerMenu(m, app.players.find((p) => p.id === menu.dataset.menu));
    const who = e.target.closest('[data-profile]');
    if (who) return openPlayerProfile(app.players.find((p) => p.id === who.dataset.profile), m.id);
  };
  $('#slots').onclick = (e) => {
    if (claimActionBarTap(e, m)) return;
    if (onRow(e)) return;
    const pay = e.target.closest('[data-pay]');
    if (pay) return openPaymentForm(m, app.players.find((p) => p.id === pay.dataset.pay));
    const free = e.target.closest('[data-free]');
    if (free) return openAddPlayer(m);
    const menu = e.target.closest('[data-menu]');
    if (menu) return openPlayerMenu(m, app.players.find((p) => p.id === menu.dataset.menu));
    const who = e.target.closest('[data-profile]');
    if (who) return openPlayerProfile(app.players.find((p) => p.id === who.dataset.profile), m.id);
  };
  $('#btn-copy').onclick = () => copyText(listText(m)).then((ok) => toast(ok ? 'Lista copiada' : 'No se pudo copiar'));
  $('#btn-share').onclick = () => shareText(listText(m));
  $('#btn-teams').onclick = () => { location.hash = `#/partido/${encodeURIComponent(m.id)}/equipos`; };
  if ($('#btn-edit-match')) $('#btn-edit-match').onclick = () => openMatchForm(m);
  if ($('#btn-notes')) $('#btn-notes').onclick = () => openNotes(m);
  const switchBtn = $('#match-date');
  if (switchBtn && switchBtn.tagName === 'BUTTON') switchBtn.onclick = () => openMatchSwitch(m);
  if ($('#btn-cancel-match')) $('#btn-cancel-match').onclick = async () => {
    if (!(await askConfirm('¿Seguro que querés cancelar el partido?', { danger: true }))) return;
    openCancel(m);
  };
  if ($('#btn-reactivate-match')) $('#btn-reactivate-match').onclick = () => reactivateMatch(m);
  if ($('#btn-del-match')) $('#btn-del-match').onclick = async () => {
    if (!(await askConfirm(`¿Borrar el partido del ${labelDate(m.date)} ${m.time} hs?`, { danger: true }))) return;
    run(app.store.deleteMatch(m.id), 'Partido borrado');
    location.hash = '#/';
  };
}

/* ───────── textos ───────── */
// v235: siempre el link completo. Sin link corto ni acortador externo.
function confirmUrlFor(m, p) {
  if (p?.confirmToken && p?.id) return confirmPageUrl({ matchId: m.id, playerId: p.id, token: p.confirmToken });
  return '';
}
function placeLine(m) {
  const court = courtLabel(m);
  return court ? `${placeOf(m)} (${court})` : placeOf(m);
}
function waMessage(m, p) {
  const slots = upcomingConfirmSlots({ players: app.players, matches: app.matches, player: p, roster: app.roster });
  return attendanceMessage({
    player: p,
    roster: app.roster,
    when: attendanceWhen(m?.date),
    time: m?.time,
    confirmUrl: confirmUrlFor(m, p),
    slots,
    toConfirm: m?.toConfirm === true,
  });
}
function listText(m) {
  const ps = playersOf(m.id);
  const cap = capOf(m);
  const lines = [`⚽ ${footballLabel(m)} · ${placeOf(m)}`, `📅 ${capitalize(labelDate(m.date))} · ${m.time} hs${m.toConfirm === true ? ' (partido a confirmar)' : ''}`];
  if (courtLabel(m)) lines.push(courtLabel(m));
  if (Number.isInteger(m.price)) lines.push(`Valor: ${formatARS(m.price)}`);
  if (m.note) lines.push(`📝 ${m.note}`);
  if (m.cancelled) lines.push('Cancelado');
  if (String(m.notes || '').trim()) lines.push(String(m.notes).trim());
  lines.push('');
  for (let i = 0; i < Math.max(cap, ps.length); i++) {
    const p = ps[i];
    const pay = p ? paymentStatusText(p) : '';
    const hold = p?.tentative === true ? 'a confirmar' : '';
    const bits = [pay, hold].filter(Boolean).join(' · ');
    const suspended = p && suspendedClass(p) ? ' (suspendido)' : '';
    lines.push(`${i + 1}. ${p ? listedName(p) + suspended : ''}${bits ? ` — ${bits}` : ''}`);
  }
  lines.push('', ps.length >= cap ? '✅ ¡Completo!' : `Faltan ${cap - ps.length}`);
  const collected = collectedLine(ps);
  if (collected) lines.push(collected);
  const summary = confirmSummary(ps);
  if (ps.length) lines.push(summary.text);
  const wait = waitingOf(m.id);
  const aside = noPlayOf(m.id);
  if (aside.length) {
    lines.push('', 'No jugó pero pagó:');
    aside.forEach((p, i) => {
      const pay = paymentStatusText(p);
      lines.push(`${i + 1}. ${listedName(p)}${suspendedClass(p) ? ' (suspendido)' : ''}${pay ? ` — ${pay}` : ''}`);
    });
  }
  if (wait.length) {
    lines.push('', 'Lista de espera:');
    wait.forEach((p, i) => {
      const pay = paymentStatusText(p);
      lines.push(`${i + 1}. ${listedName(p)}${suspendedClass(p) ? ' (suspendido)' : ''}${pay ? ` — ${pay}` : ''}`);
    });
  }
  return lines.join('\n');
}

function autoDropMarkup(m, p) {
  const candidates = autoDropCandidates({
    waitPlayer: p,
    match: m,
    players: app.players,
    matches: knownMatches(),
    roster: app.roster,
    actor: actor(),
    venues: app.venues,
  });
  if (!candidates.length) return '';
  const items = candidates.map((c) =>
    '<label class="auto-drop-item"><input type="checkbox" data-auto-drop="' + esc(p.id) + '" data-drop-target="' + esc(c.playerId) + '"' + (c.checked ? ' checked' : '') + '><span>' + esc(c.label) + '</span></label>'
  ).join('');
  return '<div class="auto-drop-box" data-auto-drop-box="' + esc(p.id) + '"><p class="auto-drop-title">' + esc(AUTO_DROP_TITLE) + '</p>' + items + '</div>';
}
function waitingSection(m, full, readOnly) {
  const allWait = waitingOf(m.id);
  const wait = allWait;
  const rows = wait.map((p, i) => {
    const idx = allWait.findIndex((item) => item.id === p.id);
    const first = idx <= 0;
    const last = idx === allWait.length - 1;
    return `
      <li class="slot wait${inviteClass(p)}${app.revealPlayerId === p.id ? ' just-added' : ''}" data-player="${esc(p.id)}">
        <div class="arrows">
          <button type="button" class="arrow-btn" data-wait-up="${esc(p.id)}" ${first ? 'disabled' : ''} aria-label="Subir prioridad de ${esc(p.name)}">↑</button>
          <button type="button" class="arrow-btn" data-wait-down="${esc(p.id)}" ${last ? 'disabled' : ''} aria-label="Bajar prioridad de ${esc(p.name)}">↓</button>
        </div>
        <span class="n">${i + 1}</span>
        <button type="button" class="who" data-profile="${esc(p.id)}">
          ${nameRow(p)}
          <div class="sub">${phoneSub(p)}
            ${friendTag(p)}${addedTag(p)}${signedUpTag(p)}${confirmTag(p, { buttons: !readOnly })}</div>
          ${payMarkup(p)}
        </button>
        ${readOnly ? '' : autoDropMarkup(m, p)}
        ${readOnly ? '' : `<button type="button" class="btn promote-btn" data-promote="${esc(p.id)}" ${full ? 'disabled' : ''} aria-label="Subir a ${esc(p.name)} al partido">Subir al partido</button>`}
        ${waButton(p, waMessage(m, p))}
        <button type="button" class="more-btn" data-menu="${esc(p.id)}" aria-label="Opciones de ${esc(p.name)}">${ICON.more}</button>
      </li>`;
  }).join('');
  return `
    <h2 class="section">Lista de espera</h2>
    ${wait.length ? `<ul class="slots" id="wait-list">${rows}</ul>` : '<p class="empty-wait" id="wait-list">Nadie en espera. Los que se anotan acá quedan al final, en orden de llegada.</p>'}`;
}

function noPlayAddButton(m, readOnly) {
  // v245 (pedido 12): cargar en «No jugó pero pagó» a alguien que ya no está en la lista.
  if (readOnly || !m || m.cancelled === true || !canAdd(m, actor().uid)) return '';
  return `<p class="no-play-add"><button type="button" class="btn" id="no-play-add">Agregar a No jugó pero pagó</button></p>`;
}

function noPlaySection(m, readOnly) {
  const rows = noPlayOf(m.id);
  if (!rows.length) return noPlayAddButton(m, readOnly);
  const full = playersOf(m.id).length >= capOf(m);
  const items = rows.map((p, i) => `
      <li class="slot wait${inviteClass(p)}${app.revealPlayerId === p.id ? ' just-added' : ''}" data-player="${esc(p.id)}">
        <span class="n">${i + 1}</span>
        <button type="button" class="who" data-profile="${esc(p.id)}">
          ${nameRow(p)}
          <div class="sub">${phoneSub(p)}
            ${friendTag(p)}${addedTag(p)}${signedUpTag(p)}</div>
          ${payMarkup(p)}
        </button>
        ${readOnly ? '' : `<button type="button" class="btn promote-btn" data-no-play-back="${esc(p.id)}" ${full ? 'disabled' : ''}>Volver al partido</button>`}
        <button type="button" class="more-btn" data-menu="${esc(p.id)}" aria-label="Opciones de ${esc(p.name)}">${ICON.more}</button>
      </li>`).join('');
  return `
    <h2 class="section" id="no-play-title">No jugó pero pagó</h2>
    <ul class="slots" id="no-play-list">${items}</ul>
    ${noPlayAddButton(m, readOnly)}`;
}

function confirmTag(p, { buttons = false } = {}) {
  // v314: en la lista de espera, un jugador marcado «a confirmar» después muestra el mismo chip y ✅❌.
  if (p?.waiting === true && p?.tentative === true && p?.noPlay !== true) {
    const waitActions = buttons ? holdButtons(p) : '';
    return `<span class="hold-line"><span class="tag hold">${esc(PENDING_HOLD_LABEL)}</span>${waitActions}</span>`;
  }
  const s = confirmStatus(p);
  if (!s) return '';
  if (p?.tentative === true) {
    const note = s.note ? `<span class="${s.said === 'si' ? 'reserved-said' : 'reserved-free'}">${esc(s.note)}</span>` : '';
    const actions = buttons ? holdButtons(p) : '';
    return `<span class="hold-line"><span class="tag hold">${esc(PENDING_HOLD_LABEL)}</span>${actions}</span>${note}`;
  }
  return `<span class="confirm-tag ${s.cls}">${s.text}</span>`;
}
/** v281/v282: ✅❌ a la derecha del chip «A Confirmar». Si no puede decidir (otro organizador), solo el chip. */
function holdButtons(p) {
  if (!isHoldPending(p) || !canConfirmSpot(p, actor().uid)) return '';
  return `<span class="pending-actions">
      <button type="button" class="pending-icon" data-accept="${esc(p.id)}" aria-label="Confirmar" title="Confirmar">✅</button>
      <button type="button" class="pending-icon" data-reject="${esc(p.id)}" aria-label="Rechazar" title="Rechazar">❌</button>
    </span>`;
}
function clearReservedSpot(player) {
  if (!player || !isHoldPending(player) || !canConfirmSpot(player, actor().uid)) return;
  confirmPlayerPlace(player, 'Lugar confirmado');
}
const REJECT_HOLD_ASK = '¿Seguro que lo rechazás?';
/**
 * v322: invitado «agendado con WhatsApp»: tiene ficha en Jugadores (rosterId) con teléfono cargado
 * y no es un invitado automático («Invitado N (…)»).
 */
function guestScheduledWithWhatsApp(guest) {
  if (!guest || guest.guestAuto === true || isAutoGuestName(guest.name)) return false;
  const rid = String(guest.rosterId || '').trim();
  if (!rid) return false;
  if (guest.hasPhone === true) return true;
  const person = (app.roster || []).find((row) => row?.id === rid);
  return !!person && (person.hasPhone === true || !!String(person.phone || '').trim() || /^[0-9a-f]{64}$/.test(String(person.phoneKey || '')));
}

/** v322: a quién le queda como saldo a favor lo pagado por cada uno al rechazar al anfitrión a confirmar. */
function rejectCreditBeneficiary(person, host) {
  if (!person || person.id === host.id) return host;
  return guestScheduledWithWhatsApp(person) ? person : host;
}

function rejectHostGuests(player) {
  if (!player || player.invitedBy) return [];
  return guestsOf(player.matchId, player.id);
}

function rejectHostAskText(host, guests) {
  const lines = [`¿Seguro que lo rechazás?`, `También se sacan del partido todos sus invitados (${joinNames(guests.map((g) => shownName(g)))}).`];
  const paid = [host, ...guests].filter((person) => paidAmountToCredit(person) > 0);
  if (paid.length) {
    const toHost = paid.filter((person) => rejectCreditBeneficiary(person, host).id === host.id);
    const own = paid.filter((person) => rejectCreditBeneficiary(person, host).id !== host.id);
    if (toHost.length) {
      lines.push(`Lo pagado por ${joinNames(toHost.map((person) => shownName(person)))} queda como saldo a favor de ${shownName(host)}.`);
    }
    for (const person of own) lines.push(`Lo pagado por ${shownName(person)} (agendado con WhatsApp) queda como saldo a favor propio de ${shownName(person)}.`);
  }
  return lines.join('\n');
}

async function rejectPendingSpot(player) {
  if (!player || !isHoldPending(player) || !canConfirmSpot(player, actor().uid)) return;
  const guests = rejectHostGuests(player);
  if (guests.length) return rejectPendingHostWithGuests(player, guests);
  if (!(await askConfirm(REJECT_HOLD_ASK))) return;
  return run((async () => {
    try { await refundAutoCredit(player); } catch { /* la baja sigue */ }
    // v314: si ya había pagado (total o parcial), lo pagado queda como saldo a favor con este organizador,
    // igual que la baja por suspensión (atómico e idempotente).
    const fresh = app.players.find((item) => item.id === player.id) || player;
    const match = knownMatches().find((item) => item.id === fresh.matchId) || null;
    const creditInput = rejectCreditInput(fresh, match);
    if (creditInput && typeof app.store?.suspendRemoveWithCredit === 'function') {
      try { await app.store.rejectSelf(player.id, { logOnly: true }); } catch { /* el registro no frena la baja */ }
      const res = await app.store.suspendRemoveWithCredit(player.id, { match, creditInput, who: app.who });
      if (res?.credited > 0) {
        await app.store.recordCreditLoad({ match, player: { ...fresh, creditTo: actor().name || app.who || '' }, amount: res.credited, solo: true });
      }
      return;
    }
    if (creditInput) {
      await app.store.adjustCredit(creditInput, app.who);
      await app.store.recordCreditLoad({ match, player: { ...fresh, creditTo: actor().name || app.who || '' }, amount: creditInput.delta, solo: true });
    }
    await app.store.rejectSelf(player.id);
  })(), 'Rechazado');
}

/**
 * v322: ❌ sobre un anfitrión «a confirmar» con invitados: avisa que también saca a sus invitados y,
 * al confirmar, los saca a todos. Lo pagado pasa a saldo a favor del anfitrión, salvo lo pagado por un
 * invitado agendado con WhatsApp, que queda como saldo a favor propio de ese invitado.
 * Misma mecánica que el rechazo simple (rejectSelf + suspendRemoveWithCredit).
 */
async function rejectPendingHostWithGuests(host, guests) {
  if (!(await askConfirm(rejectHostAskText(host, guests)))) return;
  return run((async () => {
    const match = knownMatches().find((item) => item.id === host.matchId) || null;
    const group = [...guests, host];
    for (const person of group) {
      try { await refundAutoCredit(person); } catch { /* la baja sigue */ }
    }
    for (const person of group) {
      const fresh = app.players.find((item) => item.id === person.id);
      if (!fresh) continue;
      const beneficiary = rejectCreditBeneficiary(fresh, app.players.find((item) => item.id === host.id) || host);
      const amount = paidAmountToCredit(fresh);
      const me = actor();
      const key = amount > 0 && me.uid ? (creditKeyFor(beneficiary, me.uid) || personKey(beneficiary, app.players)) : '';
      const creditInput = key ? {
        personKey: key,
        organizerUid: me.uid,
        organizerName: me.name || app.who || '',
        name: beneficiary.name || '',
        rosterId: beneficiary.rosterId || '',
        delta: amount,
        reason: 'Rechazo de a confirmar (pago a crédito)',
        match,
      } : null;
      if (fresh.id === host.id && isHoldPending(fresh)) {
        try { await app.store.rejectSelf(fresh.id, { logOnly: true }); } catch { /* el registro no frena la baja */ }
      }
      if (typeof app.store?.suspendRemoveWithCredit === 'function') {
        const res = await app.store.suspendRemoveWithCredit(fresh.id, { match, creditInput, who: app.who });
        if (res?.credited > 0) {
          await app.store.recordCreditLoad({ match, player: { ...beneficiary, creditTo: me.name || app.who || '' }, amount: res.credited, solo: true });
        }
      } else {
        if (creditInput) {
          await app.store.adjustCredit(creditInput, app.who);
          await app.store.recordCreditLoad({ match, player: { ...beneficiary, creditTo: me.name || app.who || '' }, amount, solo: true });
        }
        await app.store.deletePlayer(fresh.id);
      }
    }
    for (const person of group) if (person.waiting !== true) await retargetPromoAfterExit(person);
  })(), guests.length ? 'Rechazado. También se sacaron sus invitados' : 'Rechazado');
}

/** v314: lo pagado por un «a confirmar» que se rechaza con ❌ pasa a saldo a favor con este organizador. */
function rejectCreditInput(person, match) {
  const base = suspendCreditInput(person, match);
  return base ? { ...base, reason: 'Rechazo de a confirmar (pago a crédito)' } : null;
}

/** v314/v315: «Marcar como a confirmar» desde el menú del jugador (botón entre «Ver perfil» y «Confirmar lugar»). */
async function markPlayerHold(p) {
  if (!p || !canMarkHold(p) || typeof app.store?.markHold !== 'function') return;
  closeSheet();
  await run(app.store.markHold(p.id), `${shownName(p)} quedó a confirmar`);
}

function confirmPlayerPlace(player, okMsg) {
  if (!player) return;
  const popup = isSelfPending(player) ? window.open('', '_blank') : null;
  if (popup) popup.opener = null;
  const job = app.store.confirmSelf(player.id).then((told) => {
    if (!told?.match) {
      popup?.close();
      return told;
    }
    const phone = withAgendaPhone(told.player).phone || '';
    const text = confirmWhatsAppText(givenName(told.player, app.roster), {
      date: told.match.date,
      time: told.match.time,
      place: placeOf(told.match),
    });
    const url = waSendUrl({ phone, text });
    if (popup) popup.location = url;
    else window.open(url, '_blank', 'noopener');
    return told;
  }).catch((error) => {
    popup?.close();
    throw error;
  });
  // v297: si el aviso al jugador no salió, se dice (antes se tragaba el error).
  return run(job, okMsg).then((told) => {
    if (told?.pingFailed) toast(CONFIRM_PING_FAILED, 4500);
    return told;
  });
}
const CONFIRM_PING_FAILED = 'Lugar confirmado, pero no se pudo avisar al jugador.';

const REMINDER_BANNER = 'Faltan 2 horas: mandá los recordatorios';

function myReminderPlayers(matchId) {
  return playersForOrganizer(withAgendaPhones(playersOf(matchId), app.roster, actor()), app.who, { actor: actor(), roster: app.roster });
}

/* v317: × en el aviso de recordatorios de Próximos. Lo oculta para siempre para ese partido,
   solo en este dispositivo y solo para este organizador (localStorage). */
function remindHideKey(matchId) {
  return `f7c-remind-hide:${actor().uid || ''}:${matchId}`;
}
function reminderHidden(matchId) {
  try { return localStorage.getItem(remindHideKey(matchId)) === '1'; } catch { return false; }
}
function hideReminderBanner(matchId) {
  try { localStorage.setItem(remindHideKey(matchId), '1'); } catch { /* modo privado */ }
}

function reminderBanners(matches, { dismissible = false } = {}) {
  const now = Date.now();
  const due = (matches || []).filter((m) => needsReminderBanner(m, myReminderPlayers(m.id), now))
    .filter((m) => !(dismissible && reminderHidden(m.id)));
  if (!due.length) return '';
  return `<div class="remind-banners">${due.map((m) => {
    const mine = myReminderPlayers(m.id);
    const prog = reminderProgress(mine);
    const missing = unconfirmedForReminder(mine).map((player) => `<li class="${suspendedClass(player).trim()}">${suspendedName(player, shownName(player))}</li>`).join('');
    const banner = `<button type="button" class="remind-banner" data-remind-banner="${esc(m.id)}">
      <strong>${REMINDER_BANNER}</strong>
      <small>${esc(capitalize(labelDate(m.date)))} · ${esc(m.time || '--:--')} hs · ${prog.sent} de ${prog.total} enviados</small>
      ${missing ? `<ul class="remind-missing">${missing}</ul>` : ''}
    </button>`;
    if (!dismissible) return banner;
    return `<div class="remind-banner-wrap">${banner}<button type="button" class="remind-x" data-remind-hide="${esc(m.id)}" aria-label="Ocultar este aviso" title="Ocultar este aviso">×</button></div>`;
  }).join('')}</div>`;
}

function bindReminderBanners() {
  $('#view').querySelectorAll('[data-remind-banner]').forEach((btn) => {
    btn.onclick = () => {
      const match = matchById(btn.dataset.remindBanner);
      if (match) openReminders(match);
    };
  });
  // v317: la × oculta el aviso de ese partido en este dispositivo.
  $('#view').querySelectorAll('[data-remind-hide]').forEach((btn) => {
    btn.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      hideReminderBanner(btn.dataset.remindHide);
      btn.closest('.remind-banner-wrap')?.remove();
    };
  });
  bindSanctionPings();
}

async function openReminders(m) {
  if (m?.cancelled === true) { toast('El partido está cancelado. No se mandan recordatorios.'); return; }
  // v238: con el número de la ficha si la fila no lo trae (lo mismo que muestra la lista).
  const everyone = withAgendaPhones(playersOf(m.id), app.roster, actor());
  if (!everyone.length) { toast('No hay jugadores para avisar'); return; }
  let showAll = false;
  openSheet(`<h3>Enviar recordatorios</h3><p class="hint">Armando los links…</p>`);
  const tokens = new Map();
  try {
    for (const p of everyone) {
      if (!p.phone) continue;
      tokens.set(p.id, await app.store.ensureConfirmToken(p.id));
    }
  } catch (e) {
    console.error(e);
    toast('No se pudieron armar los links');
    closeSheet();
    return;
  }
  const fresh = everyone.map((p) => ({
    ...p,
    confirmToken: tokens.get(p.id) || p.confirmToken,
  }));
  // v258: las filas como están guardadas, con el token nuevo y sin el WhatsApp de la ficha
  // (si no, la persona no coincide con su fila del otro partido del día).
  const rosterNow = new Map(app.players.map((player) => [player.id, player]));
  for (const player of playersOf(m.id)) {
    const token = tokens.get(player.id);
    rosterNow.set(player.id, { ...player, ...rosterNow.get(player.id), ...(token ? { confirmToken: token } : {}) });
  }
  const linkById = new Map(reminderLinks({
    match: m, players: fresh, venue: placeOf(m), roster: app.roster,
    allPlayers: [...rosterNow.values()], matches: app.matches,
  }).map((row) => [row.id, row]));
  const hrefFor = (link) => link?.waUrl || '';
  const paint = () => {
    const visible = showAll ? fresh : playersForOrganizer(fresh, app.who, { actor: actor(), roster: app.roster });
    const prog = reminderProgress(visible);
    const rows = visible.map((p) => {
      const link = linkById.get(p.id);
      if (phoneHidden(p)) {
        return `<li class="remind-row"><div class="who"><div class="name${suspendedClass(p)}">${suspendedName(p, p.name)}</div><div class="sub private-wa">${esc(PRIVATE_WA_TEXT)}</div></div></li>`;
      }
      if (!link) {
        return `<li class="remind-row"><div class="who"><div class="name${suspendedClass(p)}">${suspendedName(p, p.name)}</div><div class="sub">Sin número de WhatsApp</div></div><button type="button" class="btn" data-remind-phone="${esc(p.id)}">Cargar WhatsApp</button></li>`;
      }
      const sent = !!p.reminderSentAt;
      return `<li class="remind-row" data-remind="${esc(p.id)}">
        <div class="who"><div class="name${suspendedClass(p)}">${suspendedName(p, p.name)}</div><div class="sub">${sent ? '<span class="sent">Enviado</span>' : 'Listo para enviar'}</div></div>
        <a class="btn primary" href="${esc(hrefFor(link))}" target="_blank" rel="noopener" data-send="${esc(p.id)}">${sent ? 'Enviar de nuevo' : 'Enviar'}</a>
      </li>`;
    }).join('');
    openSheet(`
      <h3>Enviar recordatorios</h3>
      <p class="hint">${esc(capitalize(labelDate(m.date)))} · ${esc(m.time)} hs. Cada Enviar abre WhatsApp con el mensaje y el link de esa persona. Hay que tocar enviar en el chat: no se manda solo.</p>
      <div class="chips" id="remind-scope">
        <button type="button" class="btn chip ${showAll ? '' : 'on'}" data-remind-scope="mine">Mis jugadores</button>
        <button type="button" class="btn chip ${showAll ? 'on' : ''}" data-remind-scope="all">Todos</button>
      </div>
      <p class="hint" id="remind-prog">${prog.sent} de ${prog.total} enviados${showAll ? ' · todos' : ' · los que anotaste'}</p>
      ${rows ? `<ul class="remind-list" id="remind-list">${rows}</ul>` : '<p class="empty-wait" id="remind-list">No anotaste a nadie en este partido.</p>'}
      <div class="sheet-actions"><button type="button" class="btn" data-close>Cerrar</button></div>`);
    $('#remind-scope').onclick = (e) => {
      const btn = e.target.closest('[data-remind-scope]');
      if (!btn) return;
      const next = btn.dataset.remindScope === 'all';
      if (next === showAll) return;
      showAll = next;
      paint();
    };
    const list = $('#remind-list');
    if (!list) return;
    list.addEventListener('click', (e) => {
      const addPhone = e.target.closest('[data-remind-phone]');
      if (addPhone) {
        const person = fresh.find((p) => p.id === addPhone.dataset.remindPhone);
        if (!person) return;
        closeSheet();
        app.wantPhoneForm = true;
        openPlayerProfile(person, m.id);
        return;
      }
      const link = e.target.closest('[data-send]');
      if (!link) return;
      const id = link.dataset.send;
      const person = fresh.find((p) => p.id === id);
      if (person) person.reminderSentAt = Date.now();
      const row = link.closest('.remind-row');
      const sub = row?.querySelector('.sub');
      if (sub) sub.innerHTML = '<span class="sent">Enviado</span>';
      link.textContent = 'Enviar de nuevo';
      const line = $('#remind-prog');
      if (line) {
        const nowProg = reminderProgress(showAll ? fresh : playersForOrganizer(fresh, app.who, { actor: actor(), roster: app.roster }));
        line.textContent = `${nowProg.sent} de ${nowProg.total} enviados${showAll ? ' · todos' : ' · los que anotaste'}`;
      }
      noteConfirmSender(id, person?.confirmToken || '');
      run(markReminderSentWithDay(id, linkById.get(id)?.alsoIds || []));
    });
  };
  paint();
}

/**
 * v258: «Enviado» en esa fila y en las de la misma persona en los otros partidos del
 * día donde juega (no la espera). Si las reglas todavía no dejan marcar la fila de un
 * partido ajeno, esa queda sin marcar y no se avisa: el mensaje ya salió.
 */
async function markReminderSentWithDay(id, alsoIds = []) {
  await app.store.markReminderSent(id);
  for (const other of alsoIds) {
    if (!other || other === id) continue;
    try {
      await app.store.markReminderSentAlso(other);
    } catch (error) {
      if (!isPermissionDenied(error)) throw error;
      console.warn('Recordatorio: no se pudo marcar como enviado players/' + other, error?.code || '');
    }
  }
}

function moveWait(matchId, id, dir, disabled) {
  if (disabled) return;
  const updates = moveWaiting(waitingOf(matchId), id, dir);
  if (!updates.length) return;
  run(app.store.setWaitOrders(updates));
}

function promoteToMatch(m, player, disabled) {
  if (disabled || !player || addBlockSelf(m)) return;
  const cap = capOf(m);
  if (playersOf(m.id).length >= cap) return;
  const job = (async () => {
    const res = await app.store.promoteFromWaiting(player.id);
    const taken = await applyAutoCredit(player.id);
    toast(taken > 0 ? `${player.name} pasó al partido. Se usó ${formatARS(taken)} del saldo.` : `${player.name} pasó al partido`);
    await offerPromotionWhatsApp(player, m);
    // v345: si la baja automática lo sacó de otro partido como titular, preguntar por ese lugar.
    await offerPromotionsAfterAutoDrop(res, new Set([m.id]));
  })();
  return run(job);
}

function openNotes(m) {
  openSheet(`
    <form id="notes-form" novalidate>
      <h3>Notas</h3>
      <p class="hint">Motivo de una cancelación, o algo que pasó en el partido. Lo ven quienes pueden ver este partido.</p>
      <label class="field"><span>Notas</span><textarea name="notes" maxlength="2000" autofocus>${esc(m.notes || '')}</textarea></label>
      <div class="sheet-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary" type="submit">Guardar</button></div>
    </form>`);
  $('#notes-form').onsubmit = (e) => {
    e.preventDefault();
    const notes = String(new FormData(e.target).get('notes') || '').slice(0, 2000);
    closeSheet();
    run(app.store.updateMatch(m.id, { notes }, app.who), 'Notas guardadas');
  };
}

function openCancel(m) {
  if (!m || matchAlreadyPlayed(m)) return;
  const signed = playersOf(m.id).length + waitingOf(m.id).length + noPlayOf(m.id).length;
  openSheet(`
    <form id="cancel-form" novalidate>
      <h3>Cancelar partido</h3>
      <p class="hint" id="cancel-hint">${signed > 0 ? `Queda cancelado, con sus ${signed} jugadores. No se borra.` : 'Queda cancelado. No se borra.'} No se mandan recordatorios y el link de confirmación deja de pedir sí o no.</p>
      <p class="hint">Si querés, escribí el motivo en las notas.</p>
      <label class="field"><span>Notas</span><textarea id="cancel-notes" name="notes" maxlength="2000">${esc(m.notes || '')}</textarea></label>
      <div class="sheet-actions"><button type="button" class="btn" data-close>Volver</button><button class="btn danger" type="submit">Cancelar partido</button></div>
    </form>`);
  $('#cancel-form').onsubmit = (e) => {
    e.preventDefault();
    const notes = String(new FormData(e.target).get('notes') || '').slice(0, 2000);
    closeSheet();
    const next = { ...m, notes, cancelled: true };
    const job = (async () => {
      await settlePromoForMatch(m.id, { leaving: true });
      await app.store.updateMatch(m.id, {
        cancelled: true,
        cancelledAt: Date.now(),
        cancelledBy: actor().uid,
        notes,
      }, app.who);
      await offerCancelWhatsApp(next);
    })();
    run(job, 'Partido cancelado');
  };
}

async function reactivateMatch(m) {
  if (!(await askConfirm('¿Volver a activar este partido?'))) return;
  run((async () => {
    await app.store.updateMatch(m.id, { cancelled: false }, app.who);
    await settlePromoForMatch(m.id, { joining: true });
  })(), 'Partido reactivado');
}

async function offerCancelWhatsApp(match) {
  const people = [...playersOf(match.id), ...waitingOf(match.id)];
  // v250: sin nadie anotado no hay a quién avisar: no se ofrece WhatsApp ni se muestra aviso.
  if (!people.length) return;
  const links = cancelLinks({ match, players: people, venue: placeOf(match), roster: app.roster });
  if (!links.length) {
    toast(people.some(phoneHidden) ? PRIVATE_WA_TEXT : 'Nadie tiene WhatsApp para avisar la cancelación.');
    return;
  }
  if (!(await askConfirm('¿Avisar por WhatsApp a los jugadores que se canceló?'))) return;
  const rows = links.map((link) => `
    <li class="remind-row">
      <div class="who"><div class="name${suspendedClass(people.find((row) => row.id === link.id))}">${suspendedName(people.find((row) => row.id === link.id), link.name)}</div></div>
      <a class="btn primary" href="${esc(link.waUrl)}" target="_blank" rel="noopener">Avisar</a>
    </li>`).join('');
  openSheet(`
    <h3>Avisar la cancelación</h3>
    <p class="hint">Cada Avisar abre WhatsApp con el mensaje. No se manda solo y no incluye el link para confirmar.</p>
    <ul class="remind-list" id="cancel-links">${rows}</ul>
    <div class="sheet-actions"><button type="button" class="btn" data-close>Cerrar</button></div>`);
}

/**
 * v345: si al subir a alguien de la lista de espera la baja automática («Al subirlo al
 * partido bajarlo automáticamente de estos partidos») lo sacó como titular de otro
 * partido, ese lugar se ofrece igual que en una baja manual: se pregunta si subir al
 * primero de la lista de espera de ese partido y, si sí, se sube y se ofrece el mismo
 * aviso por WhatsApp. Se pregunta recién después de terminar el aviso del que subió.
 * Cadena: si el que sube así también se baja solo de otro partido, se vuelve a preguntar.
 * Cada partido se pregunta una sola vez por cadena (sin ciclos ni repetidos).
 */
async function offerPromotionsAfterAutoDrop(res, asked = new Set()) {
  const freed = Array.isArray(res?.freed) ? res.freed : [];
  for (const item of freed) {
    const matchId = String(item?.matchId || '');
    if (!matchId || asked.has(matchId)) continue;
    asked.add(matchId);
    const m = matchById(matchId) || knownMatches().find((x) => x.id === matchId);
    if (!m || m.cancelled === true || matchAlreadyPlayed(m) || !canAdd(m, actor().uid)) continue;
    const top = firstEligibleWaiting({
      match: m,
      waiting: waitingOf(m.id),
      players: app.players,
      matches: knownMatches(),
      roster: app.roster,
    });
    if (!top || playersOf(m.id).length >= capOf(m)) continue;
    const promote = await askYesNo(`¿Subir a ${top.name}, el primero de la lista de espera?`);
    if (!promote) continue;
    try {
      const next = await app.store.promoteFromWaiting(top.id);
      await applyAutoCredit(top.id);
      toast(`${top.name} pasó al partido`);
      await offerPromotionWhatsApp(top, m);
      await offerPromotionsAfterAutoDrop(next, asked);
    } catch (error) {
      toast(writeFailureFor(writeFailureText(error), isAdminUser()), 4500);
    }
  }
}

async function offerPromotionWhatsApp(player, match) {
  if (phoneHidden(player)) { toast(PRIVATE_WA_TEXT); return; }
  const phone = String(player?.phone || '').trim();
  if (!phone) {
    toast(`${player.name} no tiene WhatsApp para avisarle. Lo podés cargar en el perfil.`);
    return;
  }
  const token = await app.store.ensureConfirmToken(player.id);
  if (!(await askYesNo(`¿Avisarle por WhatsApp a ${player.name} que subió al partido?`))) return;
  const pending = window.open('about:blank', '_blank');
  const confirmUrl = confirmPageUrl({ matchId: match.id, playerId: player.id, token });
  const text = promotionMessage({ player, match, venue: placeOf(match), confirmUrl, roster: app.roster });
  placeWa(pending, waSendUrl({ phone, text }));
  noteConfirmSender(player.id, token);
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch {} ta.remove(); return ok;
  }
}
function shareRosterId(player) {
  const listed = String(player?.rosterId || '').trim();
  if (listed) return listed;
  const mine = rosterForOrganizer(app.roster, actor());
  const phone = canonicalPhone(player?.phone || '');
  if (phone) {
    const found = rosterByPhone(mine, phone);
    if (found?.id) return found.id;
  }
  const key = String(player?.phoneKey || '').trim();
  if (key) {
    const found = rosterByIdentity(mine, key);
    if (found?.id) return found.id;
  }
  return '';
}
function playerShareButton(id) {
  return `<button type="button" class="icon-btn player-share" id="${id}" aria-label="Copiar enlace">${ICON.shareNodes}</button>`;
}
/** v236: los tres puntos a la derecha del ícono de compartir. */
function playerMoreControl(id, panel, rosterId = '', extra = []) {
  const person = rosterId ? (app.roster || []).find((row) => row.id === rosterId) : null;
  const canReset = !!person && canResetLink(person, staffActor()) && typeof app.store?.resetPlayerLink === 'function';
  const canMerge = id === 'profile-more' && canOfferMerge(person, actor());
  const items = [...(extra || []), ...playerMoreItems({ canCredit: canOfferCredit(staffActor()), creditAmount: panel?.shownAmount || 0, canReset, canMerge })];
  const buttons = items.map((item) => `<button type="button" class="more-item" role="menuitem" data-more="${esc(item.key)}"${item.disabled ? ' disabled' : ''}>${esc(item.label)}</button>`).join('');
  return `<div class="more-wrap"><button type="button" class="icon-btn player-more" id="${id}" aria-label="Más opciones" aria-haspopup="menu" aria-expanded="false">${ICON.more}</button><div class="more-pop" id="${id}-menu" role="menu" hidden>${buttons}</div></div>`;
}
function bindPlayerMore(id, { rosterId, phone, player = null, person = null, panel }) {
  const btn = $(`#${id}`);
  const pop = $(`#${id}-menu`);
  if (!btn || !pop) return;
  const outside = (event) => {
    if (!pop.isConnected) { document.removeEventListener('click', outside, true); return; }
    if (!pop.contains(event.target) && !btn.contains(event.target)) close();
  };
  const close = () => {
    pop.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    document.removeEventListener('click', outside, true);
  };
  btn.onclick = () => {
    if (!pop.hidden) { close(); return; }
    pop.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    document.addEventListener('click', outside, true);
  };
  pop.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); btn.focus(); }
  });
  pop.onclick = (event) => {
    const item = event.target.closest('[data-more]');
    if (!item || item.disabled) return;
    close();
    const kind = item.dataset.more;
    if (kind === 'reset') resetPlayerLinkFlow(rosterId, phone);
    else if (kind === 'share') sharePlayerLink(rosterId, phone);
    else if (kind === 'merge') {
      const target = person || (rosterId ? (app.roster || []).find((row) => row.id === rosterId) : null);
      if (target) openMergePicker(target);
    }
    else if (kind === 'credit') openCreditForm({ player, person, panel });
    else if (kind === 'refund' && Number(panel?.shownAmount) > 0) openCreditReturnForm({ player, person, panel });
  };
}
/** Compartir link: WhatsApp del jugador con el link completo; sin número, para elegir a quién. */
async function sharePlayerLink(rosterId, phone) {
  const to = String(phone || '').trim();
  const pending = to ? window.open('about:blank', '_blank') : null;
  const target = playerShareTarget({ phone: to, url: await playerShareUrl(rosterId) });
  if (!target) {
    if (pending && !pending.closed) pending.close();
    playerNotListed();
    return;
  }
  if (target.phone) { placeWa(pending, waSendUrl({ phone: target.phone, text: target.text })); return; }
  if (navigator.share) {
    try { await navigator.share({ text: target.text }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  openWa({ text: target.text });
}
/** El link completo del jugador con el código de este organizador. Vacío si no está en Jugadores. */
async function playerShareUrl(rosterId) {
  let token = '';
  try { token = await app.store?.ensureShareToken?.(actor().uid, actor().name) || ''; } catch { token = ''; }
  // v237: con el link reseteado, la clave vigente va en el link.
  let key = '';
  try { key = await app.store?.rosterLinkKey?.(rosterId) || ''; } catch { key = ''; }
  return playerLink(rosterId, token, key);
}
/** v237: «Resetear link». Confirma, rota la clave y ofrece compartir el link nuevo. */
async function resetPlayerLinkFlow(rosterId, phone) {
  const person = (app.roster || []).find((row) => row.id === rosterId);
  if (!person) { playerNotListed(); return; }
  if (!await askConfirm(linkResetQuestion(person.name), { danger: true, okText: 'Resetear' })) return;
  let done = null;
  try {
    done = await app.store.resetPlayerLink(rosterId);
  } catch (error) {
    console.error(error);
    toast('No se pudo resetear el link. Probá de nuevo.');
    return;
  }
  const missed = Number(done?.missed) || 0;
  const note = missed ? `<p class="hint">${missed === 1 ? 'Una anotación' : `${missed} anotaciones`} de otro organizador no se pudo pasar al link nuevo: no va a aparecer en el link hasta que ese organizador la vuelva a cargar.</p>` : '';
  openSheet(`<h3>Link reseteado</h3><p>Los links anteriores de ${esc(person.name || 'este jugador')} ya no funcionan.</p>${note}<div class="sheet-actions"><button type="button" class="btn" data-close>Cerrar</button><button type="button" class="btn primary" id="reset-share">Compartir link</button></div>`);
  const share = $('#reset-share');
  if (share) {
    share.onclick = () => {
      closeSheet();
      sharePlayerLink(rosterId, phone);
    };
    share.focus();
  }
}
/** v237: el link viejo de una ficha reseteada. */
function showLinkInvalid() {
  document.documentElement.classList.add('anon-lock');
  try { if (sheet?.open) sheet.close(); } catch { /* sigue cerrado */ }
  replaceView(`<div class="anon-lock" id="player-link-invalid"><p class="anon-warn" aria-hidden="true">⚠️</p><p><b>${esc(LINK_INVALID_TEXT)}</b></p></div>`);
}
function playerNotListed() {
  openSheet(`<h3>Enlace</h3><p>Este jugador todavía no está en Jugadores.</p><div class="sheet-actions"><button type="button" class="btn" data-close>Cerrar</button></div>`);
}
async function copyPlayerLink(rosterId) {
  const url = await playerShareUrl(rosterId);
  if (!url) { playerNotListed(); return; }
  if (await copyText(url)) { toast('Enlace copiado'); return; }
  openSheet(`<h3>Enlace</h3><p class="hint">No se pudo copiar. Seleccioná el enlace.</p><label class="field"><input id="player-link" readonly value="${esc(url)}"></label><div class="sheet-actions"><button type="button" class="btn" data-close>Cerrar</button></div>`);
  const input = $('#player-link');
  if (input) input.focus();
}
async function shareText(text) {
  if (navigator.share) {
    try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const ok = await copyText(text);
  toast(ok ? 'Lista copiada. Pegala en el grupo.' : 'No se pudo compartir');
  openWa({ text });
}
async function shareApp() {
  const text = appShareMessage();
  if (navigator.share) {
    try {
      await navigator.share({ title: 'Mis Partidos', text, url: appInstallUrl() });
      return;
    } catch (e) {
      if (e?.name === 'AbortError') return;
    }
  }
  const ok = await copyText(text);
  toast(ok ? 'Link copiado' : 'No se pudo copiar');
  openWa({ text });
}

/* ───────── sheet (dialog) ───────── */
/* ───────── v320: mover e intercambiar jugadores entre partidos simultáneos ───────── */
const swapClock = (t) => { const s = String(t || '').trim(); return s.length === 4 ? '0' + s : s; };
/** Otros partidos del mismo día, hora y sede donde el usuario puede anotar (participa como organizador). */
function simultaneousMatches(m) {
  if (!m || m.cancelled === true) return [];
  const uid = actor().uid;
  if (!canAdd(m, uid)) return [];
  return knownMatches()
    .filter((other) => other && other.id !== m.id && other.cancelled !== true
      && other.date === m.date && swapClock(other.time) === swapClock(m.time)
      && matchVenueId(other) === matchVenueId(m) && canAdd(other, uid))
    .sort((a, b) => String(courtLabel(a) || '').localeCompare(String(courtLabel(b) || ''), 'es', { numeric: true }) || String(a.id).localeCompare(String(b.id)));
}
function swapMatchTitle(m, index = 0) {
  return courtLabel(m) || (m?.note ? String(m.note) : `Partido ${index + 1}`);
}
function openSwapChooser(m, others) {
  openSheet(`<h3>Mover jugadores</h3><p class="hint">${esc(fmtWhen(m))} · Elegí con qué partido querés mover o intercambiar jugadores.</p>
    <div class="swap-choices">${others.map((other, i) => `<button type="button" class="btn block" data-swap-with="${esc(other.id)}">${esc(swapMatchTitle(m, 0))} ↔ ${esc(swapMatchTitle(other, i + 1))}</button>`).join('')}</div>
    <div class="sheet-actions"><button type="button" class="btn" data-close>Cancelar</button></div>`);
  sheet.querySelectorAll('[data-swap-with]').forEach((btn) => {
    btn.onclick = () => openSwapSheet(m.id, btn.dataset.swapWith);
  });
}
function openSwapSheet(leftId, rightId) {
  const left = matchById(leftId);
  const right = matchById(rightId);
  if (!left || !right) return;
  const selected = { left: new Set(), right: new Set() };
  const sideOf = (matchId) => (matchId === left.id ? 'left' : 'right');
  const title = { left: swapMatchTitle(left, 0), right: swapMatchTitle(right, 1) };
  if (title.left === title.right) { title.left = `${title.left} (1)`; title.right = `${title.right} (2)`; }
  const listOf = (match) => playersOf(match.id);
  const rowHtml = (p, side, i) => `<li class="swap-row${selected[side].has(p.id) ? ' checked' : ''}" data-swap-player="${esc(p.id)}" data-side="${side}">
      <input type="checkbox" class="swap-cb" tabindex="-1" data-swap-check="${esc(p.id)}" aria-label="Marcar ${esc(shownName(p))}"${selected[side].has(p.id) ? ' checked' : ''}>
      <span class="swap-num">${i + 1}</span>
      <span class="swap-name${suspendedClass(p)}">${suspendedName(p, shownName(p))}</span>
    </li>`;
  const colHtml = (match, side) => {
    const list = listOf(match);
    return `<div class="swap-col swap-${side}" data-swap-col="${side}" data-match="${esc(match.id)}">
      <div class="swap-colh"><span class="swap-dot"></span><span class="swap-colname">${esc(title[side])}</span> <span class="swap-count">(${list.length}/${capOf(match)})</span></div>
      <ul class="swap-list">${list.map((p, i) => rowHtml(p, side, i)).join('') || '<li class="swap-empty muted">Sin jugadores</li>'}</ul>
    </div>`;
  };
  openSheet(`<div class="swap-sheet" id="swap-sheet">
    <h3>Mover jugadores</h3>
    <p class="hint">${esc(fmtWhen(left))} · Marcá jugadores y tocá el botón, o arrastrá un jugador a la otra columna (si lo soltás sobre otro jugador, se intercambian).</p>
    <div class="swap-cols" id="swap-cols">${colHtml(left, 'left')}${colHtml(right, 'right')}</div>
    <div class="swap-bar">
      <div class="swap-marked" id="swap-marked"></div>
      <div class="err" id="swap-err"></div>
      <div class="sheet-actions"><button type="button" class="btn" data-close>Cerrar</button><button type="button" class="btn primary" id="swap-go" hidden></button></div>
    </div>
  </div>`);
  const root = $('#swap-sheet');
  const paintBar = () => {
    const l = selected.left.size;
    const r = selected.right.size;
    const go = $('#swap-go');
    const marked = $('#swap-marked');
    if (marked) marked.innerHTML = `<span>${esc(title.left)}: <b>${l}</b> ${l === 1 ? 'marcado' : 'marcados'}</span><span>${esc(title.right)}: <b>${r}</b> ${r === 1 ? 'marcado' : 'marcados'}</span>`;
    if (!go) return;
    go.hidden = !(l || r);
    if (l && r) go.textContent = `⇄ Intercambiar (${l} ↔ ${r})`;
    else if (l) go.textContent = 'Pasar →';
    else if (r) go.textContent = '← Pasar';
  };
  const repaint = () => {
    const cols = $('#swap-cols');
    if (!cols) return;
    // Si alguien ya no está (lo movió otro), sale de la selección.
    for (const side of ['left', 'right']) {
      const ids = new Set(listOf(side === 'left' ? left : right).map((p) => p.id));
      for (const id of [...selected[side]]) if (!ids.has(id)) selected[side].delete(id);
    }
    cols.innerHTML = colHtml(matchById(left.id) || left, 'left') + colHtml(matchById(right.id) || right, 'right');
    bindRows();
    paintBar();
  };
  let busy = false;
  const applyMoves = async (moves, okMsg) => {
    if (busy || !moves.length) return;
    busy = true;
    const err = $('#swap-err');
    if (err) err.textContent = '';
    try {
      await app.store.movePlayersBetweenMatches(moves, app.who);
      selected.left.clear();
      selected.right.clear();
      if (okMsg) toast(okMsg);
    } catch (error) {
      const text = error?.code === 'swap-invalid' || error?.code === 'already-in-match' ? error.message : '';
      if (text && $('#swap-err')) $('#swap-err').textContent = text;
      else toast(writeFailureFor(writeFailureText(error), isAdminUser()), 4500);
    } finally {
      busy = false;
      if ($('#swap-sheet')) repaint();
    }
  };
  const go = $('#swap-go');
  if (go) go.onclick = () => {
    const moves = [
      ...[...selected.left].map((id) => ({ id, to: right.id })),
      ...[...selected.right].map((id) => ({ id, to: left.id })),
    ];
    const l = selected.left.size;
    const r = selected.right.size;
    const msg = l && r ? 'Jugadores intercambiados' : 'Jugadores pasados';
    applyMoves(moves, msg);
  };
  function bindRows() {
    root.querySelectorAll('.swap-row[data-swap-player]').forEach((row) => {
      const id = row.dataset.swapPlayer;
      const side = row.dataset.side;
      row.addEventListener('click', (event) => {
        if (row.dataset.dragged === '1') { row.dataset.dragged = ''; return; }
        if (selected[side].has(id)) selected[side].delete(id);
        else selected[side].add(id);
        const on = selected[side].has(id);
        row.classList.toggle('checked', on);
        const cb = row.querySelector('.swap-cb');
        if (cb) cb.checked = on;
        paintBar();
        event.preventDefault();
      });
      bindDrag(row, id, side);
    });
  }
  function bindDrag(row, id, side) {
    let start = null;
    let ghost = null;
    let dragging = false;
    const clearMarks = () => root.querySelectorAll('.swap-drop, .swap-drop-col').forEach((el) => el.classList.remove('swap-drop', 'swap-drop-col'));
    const targetAt = (x, y) => {
      if (ghost) ghost.style.visibility = 'hidden';
      const el = document.elementFromPoint(x, y);
      if (ghost) ghost.style.visibility = '';
      const col = el?.closest?.('[data-swap-col]');
      if (!col || !root.contains(col) || col.dataset.swapCol === side) return null;
      const overRow = el.closest('[data-swap-player]');
      return { col, row: overRow && col.contains(overRow) ? overRow : null };
    };
    const finish = () => {
      if (ghost) ghost.remove();
      ghost = null;
      dragging = false;
      start = null;
      row.classList.remove('dragging');
      clearMarks();
    };
    row.addEventListener('pointerdown', (event) => {
      if (event.button != null && event.button !== 0) return;
      start = { x: event.clientX, y: event.clientY, id: event.pointerId };
    });
    row.addEventListener('pointermove', (event) => {
      if (!start || event.pointerId !== start.id) return;
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      if (!dragging) {
        if (Math.hypot(dx, dy) < 10) return;
        dragging = true;
        row.classList.add('dragging');
        try { row.setPointerCapture(event.pointerId); } catch { /* sin captura */ }
        ghost = document.createElement('div');
        ghost.className = 'swap-ghost';
        ghost.textContent = row.querySelector('.swap-name')?.textContent || '';
        document.body.appendChild(ghost);
      }
      event.preventDefault();
      ghost.style.left = `${event.clientX + 8}px`;
      ghost.style.top = `${event.clientY + 8}px`;
      clearMarks();
      const target = targetAt(event.clientX, event.clientY);
      if (target?.row) target.row.classList.add('swap-drop');
      else if (target?.col) target.col.classList.add('swap-drop-col');
    });
    const end = (event) => {
      if (!start || event.pointerId !== start.id) return;
      if (!dragging) { start = null; return; }
      const target = targetAt(event.clientX, event.clientY);
      row.dataset.dragged = '1';
      setTimeout(() => { row.dataset.dragged = ''; }, 300);
      finish();
      if (!target) return;
      const dest = side === 'left' ? right : left;
      const moves = [{ id, to: dest.id }];
      if (target.row) moves.push({ id: target.row.dataset.swapPlayer, to: side === 'left' ? left.id : right.id });
      applyMoves(moves, target.row ? 'Jugadores intercambiados' : 'Jugador pasado');
    };
    row.addEventListener('pointerup', end);
    row.addEventListener('pointercancel', () => { if (dragging) row.dataset.dragged = '1'; finish(); });
  }
  bindRows();
  paintBar();
  // v321: si llegan cambios de los jugadores con la hoja abierta (otro dispositivo, listener),
  // se redibujan las dos columnas al instante.
  app.refreshSwapSheet = () => { if ($('#swap-sheet')) repaint(); };
}

/* ───────── v331: mover jugadores a otro partido (otra fecha/hora) ───────── */
// v333: la cancha corta va justo después de la fecha y la hora: «Domingo 03/01 21:00 C1».
const moveWhen = (m) => {
  const court = courtMark(m);
  return [capitalize(labelDate(m.date)), m.time || '--:--', court].filter(Boolean).join(' ');
};
/** Destinos: los mismos partidos de Próximos (hoy hasta hoy + 7), sin el de origen, donde organizo. */
function moveDestinationsFor(m) {
  if (!m || m.cancelled === true || !canAdd(m, actor().uid)) return [];
  return moveDestinationMatches({ originId: m.id, matches: knownMatches(), uid: actor().uid, canOrganize: canAdd });
}
function moveFreeSpots(match) {
  return Math.max(0, capOf(match) - playersOf(match.id).length);
}
function moveDestinationLabel(match) {
  const free = moveFreeSpots(match);
  // Una cancha con número ya aparece junto a la fecha. Se conserva una cancha escrita con texto.
  const court = courtMark(match) ? '' : courtLabel(match);
  const spots = free === 0 ? 'sin lugares libres' : `${free} ${free === 1 ? 'lugar libre' : 'lugares libres'}`;
  return `${moveWhen(match)} · ${placeOf(match)}${court ? ` · ${court}` : ''} · ${spots}`;
}
/** Invitados de un anfitrión en este partido (titulares y lista de espera). */
function moveGuestsOf(matchId, hostId) {
  const mates = matesOf(matchId).filter((p) => !isNoPlay(p));
  const byId = new Map(mates.map((p) => [p.id, p]));
  return mates.filter((p) => p.id !== hostId && (p.invitedBy === hostId || rootInviterId(p, byId) === hostId));
}
/** Marca o desmarca. Al marcar un anfitrión se marcan sus invitados; después se pueden desmarcar de a uno. */
function toggleMovePick(selected, matchId, id, on) {
  if (on) {
    selected.add(id);
    for (const guest of moveGuestsOf(matchId, id)) selected.add(guest.id);
  } else selected.delete(id);
  return selected;
}

function openMoveSheet(matchId, draft = null) {
  const m = matchById(matchId) || knownMatches().find((x) => x.id === matchId);
  if (!m) return;
  const destinations = moveDestinationsFor(m);
  if (!destinations.length) { toast('No hay otros partidos próximos para mover jugadores.'); return; }
  const selected = draft?.selected instanceof Set ? new Set(draft.selected) : new Set();
  let destId = draft?.destId && destinations.some((d) => d.id === draft.destId) ? draft.destId : '';
  const mains = () => playersOf(m.id);
  const waits = () => waitingOf(m.id);
  const allRows = () => [...mains(), ...waits()];
  const rowHtml = (p, i) => `<li class="swap-row move-row${selected.has(p.id) ? ' checked' : ''}" data-move-player="${esc(p.id)}">
      <input type="checkbox" class="swap-cb" tabindex="-1" data-move-check="${esc(p.id)}" aria-label="Marcar ${esc(shownName(p))}"${selected.has(p.id) ? ' checked' : ''}>
      <span class="swap-num">${i + 1}</span>
      <span class="swap-name${suspendedClass(p)}">${suspendedName(p, shownName(p))}</span>
      ${isGuest(p) ? '<span class="move-guest muted small">invitado</span>' : ''}
    </li>`;
  const listsHtml = () => {
    const main = mains();
    const wait = waits();
    return `<ul class="swap-list move-list" id="move-list-main">${main.map((p, i) => rowHtml(p, i)).join('') || '<li class="swap-empty muted">Sin jugadores</li>'}</ul>
      ${wait.length ? `<h4 class="move-wait-title" id="move-wait-title">En lista de espera</h4>
      <ul class="swap-list move-list move-wait-list" id="move-list-wait">${wait.map((p, i) => rowHtml(p, i)).join('')}</ul>` : ''}`;
  };
  const destOptions = () => `<option value="">Elegí el partido destino</option>${destinations.map((d) => `<option value="${esc(d.id)}"${d.id === destId ? ' selected' : ''}>${esc(moveDestinationLabel(d))}</option>`).join('')}`;
  openSheet(`<div class="move-sheet" id="move-sheet" data-match="${esc(m.id)}">
    <h3>Mover jugadores a otro partido</h3>
    <p class="hint">Desde ${esc(moveWhen(m))} · ${esc(placeOf(m))}. Marcá los jugadores y elegí a qué partido van. Los de la lista de espera entran como titulares en el destino.</p>
    <label class="move-all"><input type="checkbox" id="move-all"> <span>Seleccionar todos</span></label>
    <div id="move-lists">${listsHtml()}</div>
    <label class="move-dest-label" for="move-dest">Partido destino</label>
    <select id="move-dest" class="move-dest">${destOptions()}</select>
    <div class="move-count" id="move-count"></div>
    <div class="err" id="move-err" role="alert"></div>
    <div class="sheet-actions"><button type="button" class="btn" data-close>Cancelar</button><button type="button" class="btn primary" id="move-go">Mover</button></div>
  </div>`);
  const root = $('#move-sheet');
  const prune = () => {
    const ids = new Set(allRows().map((p) => p.id));
    for (const id of [...selected]) if (!ids.has(id)) selected.delete(id);
  };
  const paint = () => {
    prune();
    root.querySelectorAll('[data-move-player]').forEach((row) => {
      const on = selected.has(row.dataset.movePlayer);
      row.classList.toggle('checked', on);
      const cb = row.querySelector('.swap-cb');
      if (cb) cb.checked = on;
    });
    const all = $('#move-all');
    const rows = allRows();
    if (all) {
      all.checked = rows.length > 0 && rows.every((p) => selected.has(p.id));
      all.indeterminate = !all.checked && rows.some((p) => selected.has(p.id));
    }
    const n = selected.size;
    const count = $('#move-count');
    if (count) count.textContent = `${n} ${n === 1 ? 'jugador seleccionado' : 'jugadores seleccionados'}`;
    const go = $('#move-go');
    if (go) go.disabled = n === 0;
  };
  const setErr = (text) => { const err = $('#move-err'); if (err) err.textContent = text || ''; };
  root.addEventListener('click', (event) => {
    const row = event.target.closest('[data-move-player]');
    if (!row || !root.contains(row)) return;
    event.preventDefault();
    const id = row.dataset.movePlayer;
    toggleMovePick(selected, m.id, id, !selected.has(id));
    setErr('');
    paint();
  });
  const selectAll = $('#move-all');
  if (selectAll) selectAll.onchange = () => {
    const rows = allRows();
    if (selectAll.checked) for (const p of rows) selected.add(p.id);
    else selected.clear();
    setErr('');
    paint();
  };
  const dest = $('#move-dest');
  if (dest) dest.onchange = () => { destId = dest.value; setErr(''); };
  let busy = false;
  const go = $('#move-go');
  if (go) go.onclick = async () => {
    if (busy) return;
    prune();
    if (!selected.size) { setErr('Marcá al menos un jugador.'); return; }
    if (!destId) { setErr('Elegí el partido destino.'); return; }
    const target = matchById(destId) || knownMatches().find((x) => x.id === destId);
    if (!target) { setErr('Ese partido ya no está.'); return; }
    // Lugares: cuentan todos los que se van a mover, también los que vienen de la lista de espera.
    const ids = allRows().filter((p) => selected.has(p.id)).map((p) => p.id);
    let preview;
    try {
      preview = planMoveToOtherMatch({ fromId: m.id, toId: target.id, ids, players: app.players, matches: knownMatches() });
    } catch (error) {
      setErr(error?.code === 'no-spots' || error?.code === 'move-invalid' ? error.message : 'No se pudo preparar el movimiento.');
      return;
    }
    if (!preview.moving.length) {
      setErr(`No se movió a nadie: ${joinNames(preview.skipped.map((s) => s.name))} ya ${preview.skipped.length === 1 ? 'está anotado' : 'están anotados'} en el partido destino.`);
      return;
    }
    const n = preview.moving.length;
    const question = `¿Mover ${n} ${n === 1 ? 'jugador' : 'jugadores'} del ${moveWhen(m)} al ${moveWhen(target)}?`;
    const ok = await askMoveConfirm(question);
    if (!ok) { openMoveSheet(m.id, { selected, destId }); return; }
    busy = true;
    try {
      const result = await app.store.movePlayersToOtherMatch(m.id, target.id, ids, app.who);
      closeSheet();
      const moved = result?.moved || [];
      const skipped = result?.skipped || [];
      const parts = [];
      if (moved.length) parts.push(`${moved.length} ${moved.length === 1 ? 'jugador movido' : 'jugadores movidos'} al ${moveWhen(target)}`);
      if (skipped.length) parts.push(`No se ${skipped.length === 1 ? 'movió' : 'movieron'} porque ya ${skipped.length === 1 ? 'estaba anotado' : 'estaban anotados'} en el destino: ${joinNames(skipped.map((s) => s.name))}`);
      if (parts.length) toast(parts.join('. '), skipped.length ? 6000 : 3000);
      if (moved.length) await offerPromotionAfterMove(m.id, moved);
    } catch (error) {
      const text = error?.code === 'no-spots' || error?.code === 'move-invalid' ? error.message : '';
      openMoveSheet(m.id, { selected, destId });
      if (text) { const err = $('#move-err'); if (err) err.textContent = text; }
      else toast(writeFailureFor(writeFailureText(error), isAdminUser()), 4500);
    } finally {
      busy = false;
    }
  };
  paint();
}

function askMoveConfirm(title) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (yes) => {
      if (settled) return;
      settled = true;
      resolve(!!yes);
    };
    openSheet(`
      <h3 id="move-confirm-title">${esc(title)}</h3>
      <div class="choice">
        <button type="button" class="btn primary" id="move-confirm-yes">Confirmar</button>
        <button type="button" class="btn" id="move-confirm-no">Cancelar</button>
      </div>`);
    $('#move-confirm-yes').onclick = () => finish(true);
    $('#move-confirm-no').onclick = () => finish(false);
    const onClose = () => {
      if (sheet.open) return;
      sheet.removeEventListener('close', onClose);
      finish(false);
    };
    sheet.addEventListener('close', onClose);
  });
}

/** v331: si al mover titulares se liberó lugar y queda lista de espera, pregunta si subir al primero (igual que al borrar). */
async function offerPromotionAfterMove(fromId, moved) {
  const m = matchById(fromId) || knownMatches().find((x) => x.id === fromId);
  if (!m) return;
  if (!moved.some((row) => row.wasWaiting !== true)) return;
  const top = firstEligibleWaiting({
    match: m,
    waiting: waitingOf(m.id),
    players: app.players,
    matches: knownMatches(),
    roster: app.roster,
  });
  if (!top || playersOf(m.id).length >= capOf(m)) return;
  const promote = await askYesNo(`¿Subir a ${top.name}, el primero de la lista de espera?`);
  if (!promote) return;
  try {
    const res = await app.store.promoteFromWaiting(top.id);
    await applyAutoCredit(top.id);
    await offerPromotionWhatsApp(top, m);
    toast(`${top.name} pasó al partido`);
    await offerPromotionsAfterAutoDrop(res, new Set([m.id]));
  } catch (error) {
    toast(writeFailureFor(writeFailureText(error), isAdminUser()), 4500);
  }
}

const sheet = $('#sheet');
const tabbar = $('#tabbar');
const tabSlot = $('#tab-slot');
let sheetLocked = false;
function restoreTabs() {
  if (!tabbar || !tabSlot || tabbar.parentElement === tabSlot) return;
  tabSlot.append(tabbar);
  tabSlot.style.minHeight = '';
}
/* Mientras hay una hoja abierta, las pestañas viven dentro del diálogo
   para seguir tocables. La hoja queda debajo y no las tapa. */
function liftTabs() {
  if (!tabbar || !sheet.open) return;
  placeBars();
  if (tabbar.parentElement === sheet) return;
  if (tabSlot) tabSlot.style.minHeight = `${tabbar.offsetHeight}px`;
  sheet.prepend(tabbar);
  placeBars();
}
function openSheet(html, { locked = false } = {}) {
  sheetLocked = locked;
  restoreTabs();
  sheet.classList.toggle('sheet-swap-full', html.includes('id="swap-sheet"'));
  sheet.innerHTML = `<div class="sheet-body">${html}</div>`;
  if (!sheet.open) sheet.showModal();
  liftTabs();
  const first = sheet.querySelector('[autofocus]');
  if (first) setTimeout(() => first.focus(), 50);
  return sheet;
}
/** Buscar guardados con el teclado abierto: esconder el pie para dejar ver los resultados. */
function rosterSearchKeyboard(form, inset, viewHeight) {
  if (!form || form.id !== 'player-form') return false;
  if (document.activeElement?.id !== 'roster-find') return false;
  if (inset > 60) return true;
  if (!window.visualViewport) return true;
  const base = Number(form.dataset.fullHeight || 0);
  return base > 0 && viewHeight < base - 80;
}
/** Sube la hoja de pago cuando el teclado achica la zona visible. */
function syncPayDock(metrics) {
  const form = document.querySelector('#pay-form') || document.querySelector('#player-form');
  const body = form?.closest('.sheet-body');
  if (!body) return null;
  const vv = window.visualViewport;
  const innerHeight = metrics?.innerHeight ?? window.innerHeight;
  const viewHeight = metrics?.viewHeight ?? vv?.height ?? innerHeight;
  const offsetTop = metrics?.offsetTop ?? vv?.offsetTop ?? 0;
  if (form?.id === 'player-form' && !form.dataset.fullHeight) {
    form.dataset.fullHeight = String(Math.round(vv?.height || window.innerHeight));
  }
  const root = getComputedStyle(document.documentElement);
  const header = parseFloat(root.getPropertyValue('--header-h')) || document.querySelector('.topbar')?.offsetHeight || 64;
  const tabs = parseFloat(root.getPropertyValue('--tabbar-h')) || tabbar?.offsetHeight || 56;
  // v330: el teclado tapa innerHeight - viewHeight. Sumar offsetTop hacía que, cuando Chrome
  // desplaza el viewport visual para centrar el campo, el margen bajara a 0 y la hoja cayera,
  // y al volver el scroll subiera otra vez (el rebote al tocar Efectivo).
  const inset = Math.max(0, Math.round(innerHeight - viewHeight));
  const search = rosterSearchKeyboard(form, inset, viewHeight);
  form.classList.toggle('search-keyboard', search);
  const maxHeight = Math.max(220, Math.round(viewHeight - header - tabs - (search ? 0 : 12)));
  const margin = inset > 0 ? `${inset}px` : '';
  const limit = inset > 0 ? `${maxHeight}px` : '';
  // v330: solo escribe si cambió, para no forzar otro layout en cada evento del teclado.
  const layoutChanged = body.style.marginBottom !== margin || body.style.maxHeight !== limit;
  if (body.style.marginBottom !== margin) body.style.marginBottom = margin;
  if (body.style.maxHeight !== limit) body.style.maxHeight = limit;
  const scroller = form.querySelector('#pay-scroll, #player-scroll');
  const hits = form.querySelector('#roster-hits');
  const active = document.activeElement;
  if (search && scroller) {
    const label = form.querySelector('#roster-find')?.closest('label');
    if (label) scroller.scrollTop += label.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 2;
    if (hits) {
      const fieldBottom = label ? label.getBoundingClientRect().bottom : body.getBoundingClientRect().top;
      const room = Math.floor(body.getBoundingClientRect().bottom - fieldBottom - 8);
      hits.style.maxHeight = `${Math.max(96, room)}px`;
    }
  } else if (hits) {
    hits.style.maxHeight = '';
  }
  // v330: acomoda el campo solo cuando cambió el alto de la hoja; si no, pelea con el scroll nativo.
  if (!search && layoutChanged && scroller && active && scroller.contains(active) && active !== scroller) {
    const box = active.getBoundingClientRect();
    const view = scroller.getBoundingClientRect();
    if (box.bottom > view.bottom - 8) scroller.scrollTop += box.bottom - view.bottom + 16;
    else if (box.top < view.top + 8) scroller.scrollTop -= view.top - box.top + 16;
  }
  return { inset, maxHeight, search };
}
function bindPayDock() {
  app.syncPayDock = syncPayDock;
  syncPayDock();
  const scroller = document.querySelector('#pay-scroll, #player-scroll');
  if (scroller && !scroller.dataset.dock) {
    scroller.dataset.dock = '1';
    scroller.addEventListener('focusin', () => syncPayDock());
    scroller.addEventListener('focusout', () => setTimeout(() => syncPayDock(), 0));
  }
}
if (window.visualViewport) {
  // v330: un solo ajuste por frame, y solo cuando cambia el alto visible (resize).
  // El scroll del viewport visual no cambia el alto del teclado: reaccionar a él movía la hoja.
  let payDockFrame = 0;
  window.visualViewport.addEventListener('resize', () => {
    if (payDockFrame) return;
    payDockFrame = requestAnimationFrame(() => {
      payDockFrame = 0;
      syncPayDock();
    });
  });
}
function closeSheet() { sheetLocked = false; if (sheet.open) sheet.close(); }
sheet.addEventListener('close', () => {
  sheet.classList.remove('sheet-swap-full');
  const body = sheet.querySelector('.sheet-body');
  if (!body) return;
  body.style.marginBottom = '';
  body.style.maxHeight = '';
});
if (tabbar) tabbar.addEventListener('click', (e) => {
  if (!app.session?.user) { e.preventDefault(); return; }
  const link = e.target.closest('a[href]');
  if (!link || !sheet.open) return;
  e.preventDefault();
  const href = link.getAttribute('href');
  closeSheet();
  if (href && location.hash !== href) location.hash = href;
});
sheet.addEventListener('cancel', (e) => { if (sheetLocked) e.preventDefault(); });
sheet.addEventListener('click', (e) => {
  if (e.target === sheet && !sheetLocked) closeSheet();
  if (e.target.closest('[data-close]')) closeSheet();
});

function openWa({ phone = '', text = '' } = {}) {
  window.open(waSendUrl({ phone, text }), '_blank', 'noopener');
}

function placeWa(win, url) {
  if (win && !win.closed) {
    win.location.replace(url);
    return;
  }
  window.location.href = url;
}

/* Ajustes */
function usageMeterHtml(doc) {
  const totals = usageTotals(doc);
  const rows = [
    ['Lecturas', totals.reads, 50000],
    ['Escrituras', totals.writes, 20000],
    ['Borrados', totals.deletes, 20000],
  ];
  const bars = rows.map(([label, used, limit]) => {
    const level = usageLevel(used, limit);
    const width = Math.max(0, Math.min(100, limit ? Math.round((used / limit) * 100) : 0));
    return `<div class="usage-row ${level}"><span>${esc(label)}</span><div class="usage-bar"><i style="width:${width}%"></i></div></div>`;
  }).join('');
  return `<section id="usage-meter"><p class="hint">Estimación. Cada teléfono suma lo que contó hoy; puede ir unos minutos atrás.</p><p id="usage-line">${esc(usageSummary(doc))}</p>${bars}</section>`;
}
function openSettings() {
  if (!app.session?.user) return;
  const demo = app.session?.mode !== 'firebase';
  openSheet(`
    <h3>Ajustes</h3>
    ${demo ? '<p class="hint">Modo demo: los datos se guardan solo en este dispositivo.</p>' : ''}
    <p class="hint" id="set-who">Entraste como ${esc(app.who || '—')} · ${app.role === 'admin' ? 'administrador' : 'organizador'}.</p>
    ${app.role === 'admin' ? usageMeterHtml(app.usage) : ''}
    <form id="price-form" novalidate>
      <p class="hint">Precios. Los ven todos al toque.</p>
      ${app.pricesError ? `<p class="hint">${esc(app.pricesError)}</p>` : ''}
      <label class="field"><span>Un partido</span><input name="matchPrice" inputmode="numeric" autocomplete="off" value="${livePrices().matchPrice}"></label>
      <label class="field"><span>Promo 2 partidos</span><input name="promo2Price" inputmode="numeric" autocomplete="off" value="${livePrices().promo2Price}"></label>
      <label class="field"><span>Promo 3 partidos</span><input name="promo3Price" inputmode="numeric" autocomplete="off" value="${livePrices().promo3Price}"></label>
      <div class="err" id="price-err"></div>
      <button class="btn" type="submit">Guardar precios</button>
    </form>
    ${app.role === 'admin' ? `<section id="set-autoservicio" class="set-section">
      <h4 class="set-title">Autoservicio</h4>
      <form id="signup-limit-form" novalidate>
        <p class="hint">Límite para anotarse solo. Lo usa la ficha del jugador.</p>
        <label class="field"><span>Movimientos máximos</span><input name="maxMoves" id="signup-max" inputmode="numeric" autocomplete="off" value="${signupLimitFrom(app.signupLimit).maxMoves}"></label>
        <label class="field"><span>Tiempo para restablecer (minutos)</span><input name="windowMinutes" id="signup-minutes" inputmode="numeric" autocomplete="off" value="${signupLimitFrom(app.signupLimit).windowMinutes}"></label>
        <div class="err" id="signup-limit-err"></div>
        <button class="btn" type="submit">Guardar límite</button>
      </form>
      <form id="guest-limit-form" novalidate>
        <label class="field"><span>Límite de invitados</span><input name="guestLimit" id="guest-limit" inputmode="numeric" autocomplete="off" value="${guestLimitFrom(app.signupLimit)}"></label>
        <div class="err" id="guest-limit-err"></div>
        <button class="btn" type="submit">Guardar límite de invitados</button>
      </form>
      <form id="self-pay-form" novalidate>
        <p class="hint">Estado del pago que ve el jugador debajo de «Confirmado». Apagado, no se muestra.</p>
        ${SELF_PAY_KEYS.map((key) => `<label class="checkline" id="self-pay-${key}"><input type="checkbox" name="${key}" data-self-pay="${key}"${selfPayShowFrom(app.selfPayShow)[key] ? ' checked' : ''}><span>${esc(SELF_PAY_LABELS[key])}</span></label>`).join('')}
        <div class="err" id="self-pay-err"></div>
      </form>
    </section>` : ''}
    <label class="field" id="text-size-field"><span>Tamaño del texto</span>
      <select id="set-text-size" aria-label="Tamaño del texto">
        ${TEXT_SIZES.map((step, i) => `<option value="${i}"${i === readTextSize() ? ' selected' : ''}>${esc(step.label)}</option>`).join('')}
      </select>
    </label>
    <label class="field" id="theme-field"><span>Tema</span>
      <select id="set-theme" aria-label="Tema">
        <option value="light"${readTheme() === 'light' ? ' selected' : ''}>Claro</option>
        <option value="dark"${readTheme() === 'dark' ? ' selected' : ''}>Oscuro</option>
        <option value="auto"${readTheme() === 'auto' ? ' selected' : ''}>Automático según el sistema</option>
      </select>
    </label>
    <label class="checkline" id="set-show-level"><input type="checkbox" id="set-show-level-on"${readShowLevel() ? ' checked' : ''}><span>Mostrar nivel de juego</span></label>
    <div class="menu" id="set-sections">
      <button type="button" class="btn" id="set-share-app">Compartir app</button>
      <button type="button" class="btn" id="set-venues">Sedes</button>
      ${app.role === 'admin' ? '<button type="button" class="btn" id="set-hist-import">Importar partidos desde texto</button>' : ''}
      ${app.role === 'admin' ? '<a class="btn" id="set-organizers" href="#/usuarios">Organizadores</a>' : ''}
    </div>
    ${app.role === 'admin' ? `<div class="menu" id="set-db">
      <p class="hint">Base de datos</p>
      <button type="button" class="btn" id="set-backup">Hacer backup</button>
      <button type="button" class="btn" id="set-restore">Cargar base de datos desde un backup</button>
      <button type="button" class="btn danger" id="set-reset-db">Resetear base de datos</button>
    </div>` : ''}
    <label class="checkline" id="set-activity"><input type="checkbox" id="set-activity-on"${notifyEnabled() ? ' checked' : ''}><span>Notificaciones</span></label>
    <p class="hint">Cuando otro organizador anota, da de baja o crea un partido que podés ver. Con el permiso del teléfono, también avisa si alguien se anota, se baja o entra en la espera aunque la app esté cerrada.</p>
    <div class="menu">
      <button class="btn" id="set-notify">Aviso 2 horas antes</button>
      ${demo ? '<button class="btn danger" id="set-clear">Borrar datos de demo</button>' : ''}
      ${ACCESS_CODE ? '<button class="btn" id="set-forget">Olvidar código de acceso</button>' : ''}
      <button class="btn" id="set-logout">Cerrar sesión</button>
      <button class="btn ghost" data-close>Cerrar</button>
    </div>
    ${isTrialPage() ? '<p class="hint" id="trial-settings">Versión de prueba. El backup se carga en esta copia, no en producción.</p>' : ''}
    <p class="footer-note" id="app-version">Versión ${APP_VERSION}</p>`);
  $('#price-form').onsubmit = (e) => {
    e.preventDefault();
    const form = e.target;
    const rec = priceRecord({ matchPrice: form.matchPrice.value, promo2Price: form.promo2Price.value, promo3Price: form.promo3Price.value });
    if (!rec.ok) { $('#price-err').textContent = rec.error; return; }
    $('#price-err').textContent = '';
    Promise.resolve(app.store.setPrices(rec.patch)).then(() => toast('Precios guardados')).catch((error) => {
      if (isPermissionDenied(error)) toast(PRICES_DENIED_WRITE);
      else $('#price-err').textContent = error?.message || 'No se pudieron guardar los precios.';
    });
  };
  const limitForm = $('#signup-limit-form');
  if (limitForm) {
    if (!app.signupLimit) {
      Promise.resolve(app.store.loadSignupLimit?.()).then((limit) => {
        if (!limit || !sheet.open || !$('#signup-limit-form')) return;
        app.signupLimit = limit;
        $('#signup-max').value = String(limit.maxMoves);
        $('#signup-minutes').value = String(limit.windowMinutes);
      }).catch(() => {});
    }
    limitForm.onsubmit = (e) => {
      e.preventDefault();
      const form = e.target;
      const rec = signupLimitRecord({ maxMoves: form.maxMoves.value, windowMinutes: form.windowMinutes.value });
      if (!rec.ok) { $('#signup-limit-err').textContent = rec.error; return; }
      $('#signup-limit-err').textContent = '';
      Promise.resolve(app.store.setSignupLimit(rec.patch)).then((saved) => {
        app.signupLimit = saved;
        toast('Límite guardado');
      }).catch((error) => {
        if (isPermissionDenied(error)) $('#signup-limit-err').textContent = 'Solo el administrador puede guardar este límite.';
        else $('#signup-limit-err').textContent = error?.message || 'No se pudo guardar el límite.';
      });
    };
  }
  const guestLimitForm = $('#guest-limit-form');
  if (guestLimitForm) {
    Promise.resolve(app.store.loadSignupLimit?.()).then((limit) => {
      if (!limit || !$('#guest-limit')) return;
      app.signupLimit = limit;
      $('#guest-limit').value = String(guestLimitFrom(limit));
    }).catch(() => {});
    guestLimitForm.onsubmit = (e) => {
      e.preventDefault();
      Promise.resolve(app.store.setGuestLimit(e.target.guestLimit.value)).then((saved) => {
        app.signupLimit = { ...(app.signupLimit || {}), guestLimit: saved };
        toast('Límite de invitados guardado');
      }).catch((error) => {
        $('#guest-limit-err').textContent = isPermissionDenied(error) ? 'Solo el administrador puede guardar este límite.' : (error?.message || 'No se pudo guardar el límite.');
      });
    };
  }
  // v298: Ajustes › Autoservicio: qué estados de pago ve el jugador. Se guarda al tocar cada uno.
  const selfPayForm = $('#self-pay-form');
  if (selfPayForm) {
    const paintSelfPay = (show) => {
      for (const key of SELF_PAY_KEYS) {
        const box = selfPayForm.querySelector(`[data-self-pay="${key}"]`);
        if (box) box.checked = show[key] === true;
      }
    };
    Promise.resolve(app.store.loadSelfPayShow?.({ fresh: true })).then((show) => {
      if (!show || !sheet.open || !$('#self-pay-form')) return;
      app.selfPayShow = selfPayShowFrom(show);
      paintSelfPay(app.selfPayShow);
    }).catch(() => {});
    selfPayForm.onsubmit = (e) => e.preventDefault();
    selfPayForm.onchange = () => {
      const next = {};
      for (const key of SELF_PAY_KEYS) next[key] = selfPayForm.querySelector(`[data-self-pay="${key}"]`)?.checked === true;
      $('#self-pay-err').textContent = '';
      Promise.resolve(app.store.setSelfPayShow(next)).then((saved) => {
        app.selfPayShow = selfPayShowFrom(saved);
        toast('Autoservicio guardado');
      }).catch((error) => {
        paintSelfPay(selfPayShowFrom(app.selfPayShow));
        if (isPermissionDenied(error)) $('#self-pay-err').textContent = 'Solo el administrador puede cambiar esto.';
        else $('#self-pay-err').textContent = error?.message || 'No se pudo guardar.';
      });
    };
  }
  const sizePick = $('#set-text-size');
  if (sizePick) sizePick.onchange = () => { saveTextSize(Number(sizePick.value)); syncTextSize(); };
  const themePick = $('#set-theme');
  if (themePick) themePick.onchange = () => { saveTheme(themePick.value); requestAnimationFrame(placeBars); };
  // v324: se guarda en este dispositivo y se vuelve a dibujar la pantalla de atrás al toque.
  const showLevelToggle = $('#set-show-level-on');
  if (showLevelToggle) showLevelToggle.onchange = () => {
    saveShowLevel(showLevelToggle.checked === true);
    viewHtml = '';
    render();
  };
  const venuesBtn = $('#set-venues');
  if (venuesBtn) venuesBtn.onclick = () => openVenues();
  // v318: «Importar partidos desde texto» vive en Ajustes, solo para el admin.
  const histImportBtn = $('#set-hist-import');
  if (histImportBtn) histImportBtn.onclick = () => { if (app.role === 'admin') openHistoryImport(); };
  const shareAppBtn = $('#set-share-app');
  if (shareAppBtn) shareAppBtn.onclick = () => { void shareApp(); };
  const backupBtn = $('#set-backup');
  if (backupBtn) backupBtn.onclick = () => openBackup();
  const restoreBtn = $('#set-restore');
  if (restoreBtn) restoreBtn.onclick = () => openRestore();
  const resetDbBtn = $('#set-reset-db');
  if (resetDbBtn) resetDbBtn.onclick = () => openResetDb();
  const users = $('#set-organizers');
  if (users) users.onclick = () => closeSheet();
  const activityToggle = $('#set-activity-on');
  if (activityToggle) activityToggle.onchange = () => {
    const uid = actor().uid;
    if (!uid) return;
    const on = activityToggle.checked === true;
    localStorage.setItem(notifyOnKey(uid), on ? '1' : '0');
    if (on) localStorage.setItem(notifySeenKey(uid), String(Date.now()));
    paintActivity();
    if (on) {
      registerOrganizerPush(app.store).then((result) => {
        if (result.reason === 'no-vapid') toast('Falta la clave de avisos. Con la app abierta igual te enterás.');
        else if (result.reason === 'denied') toast('Sin permiso del teléfono no llega el aviso con la app cerrada.');
      }).catch(() => toast('No se pudo guardar el aviso del teléfono.'));
    }
  };
  $('#set-notify').onclick = async () => {
    if (typeof Notification === 'undefined') { toast('Este navegador no muestra avisos'); return; }
    let perm = Notification.permission;
    if (perm === 'default') perm = await Notification.requestPermission();
    toast(perm === 'granted'
      ? 'Listo. Si la app está abierta cuando falten 2 horas, te avisa.'
      : 'Sin permiso no hay aviso. El cartel en la app sigue igual.');
  };
  const clr = $('#set-clear');
  if (clr) clr.onclick = async () => { if (await askConfirm('¿Borrar todos los partidos y jugadores de demo?', { danger: true })) { app.store.clearAll(); closeSheet(); toast('Datos de demo borrados'); } };
  const forget = $('#set-forget');
  if (forget) forget.onclick = () => { localStorage.removeItem(CODE_KEY); location.reload(); };
  $('#set-logout').onclick = () => {
    closeSheet();
    if (isPlayerDeepLink(location.hash)) history.replaceState(null, '', `${location.pathname}${location.search}`);
    else if (/^#\/?partido\//i.test(location.hash || '')) history.replaceState(null, '', `${location.pathname}${location.search}#/`);
    try {
      sessionStorage.removeItem('f7c-session');
      sessionStorage.removeItem('f7c-tab');
      sessionStorage.removeItem('f7c-later');
    } catch { /* modo privado */ }
    app.session.logout();
  };
}

function saveBackupFile(filename, text) {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

async function shareBackupFile(filename, text) {
  // Chrome solo comparte ciertos tipos y .json no está: va como .txt (adentro, el mismo JSON).
  const { shareableBackupName } = await driveApi();
  const file = new File([text], shareableBackupName(filename), { type: 'text/plain' });
  const payload = { files: [file], title: 'Backup de Mis Partidos' };
  const can = typeof navigator.share === 'function' && (typeof navigator.canShare !== 'function' || navigator.canShare(payload));
  if (can) {
    try {
      await navigator.share(payload);
      return 'shared';
    } catch (error) {
      if (error?.name === 'AbortError') return 'cancelled';
    }
  }
  saveBackupFile(filename, text);
  return 'downloaded';
}

function failBackup(error) {
  console.error(error);
  toast(backupSurfaceMessage(error, 'No se pudo hacer el backup.'), 7000);
}

async function currentBackupFile() {
  const when = new Date();
  const backup = await app.store.exportDatabase({ when });
  return { filename: backupFilename(when), text: JSON.stringify(backup, null, 2) };
}

function openResetDb() {
  if (app.role !== 'admin') return;
  openSheet(`
    <h3>Resetear base de datos</h3>
    <p class="backup-warn">Se borra todo lo cargado: partidos, jugadores, plantel, pagos, sedes, precios, teléfonos, links, compensaciones y el registro. Las cuentas para entrar quedan. Conviene hacer un backup antes.</p>
    <p class="hint">Si después no hay sedes, al abrir de nuevo vuelve Polideportivo Colegiales.</p>
    <div class="menu">
      <button type="button" class="btn" id="reset-go-backup">Hacer backup</button>
    </div>
    <label class="field"><span>Escribí BORRAR para confirmar</span><input id="reset-word" autocomplete="off" autocapitalize="characters"></label>
    <p class="err" id="reset-err"></p>
    <p class="backup-status" id="reset-status" aria-live="polite"></p>
    <div class="menu">
      <button type="button" class="btn danger" id="reset-apply" disabled>Borrar todo</button>
      <button type="button" class="btn ghost" data-close>Cerrar</button>
    </div>`);
  const word = $('#reset-word');
  const apply = $('#reset-apply');
  word.oninput = () => { apply.disabled = word.value.trim() !== 'BORRAR'; };
  $('#reset-go-backup').onclick = () => openBackup();
  apply.onclick = () => {
    if (word.value.trim() !== 'BORRAR') return;
    apply.disabled = true;
    word.disabled = true;
    const status = $('#reset-status');
    status.className = 'backup-status';
    status.textContent = resetProgressText(0, 0);
    $('#reset-err').textContent = '';
    app.store.resetDatabase(({ done, total }) => {
      status.textContent = resetProgressText(done, total);
    }).then(() => {
      closeSheet();
      toast('Base de datos vacía');
    }).catch((error) => {
      apply.disabled = word.value.trim() !== 'BORRAR';
      word.disabled = false;
      status.textContent = '';
      const msg = backupSurfaceMessage(error, 'No se pudo borrar. La base no respondió. No se terminó de borrar.');
      $('#reset-err').textContent = msg;
      toast(msg, 7000);
    });
  };
}

function backupSummaryHtml(summary) {
  const rows = BACKUP_COLLECTIONS.map((name) => `<li><span>${esc(COLLECTION_LABELS[name])}</span><b>${summary.counts[name]}</b></li>`).join('');
  const sub = summary.subcollections ? `<li><span>Subcolecciones</span><b>${summary.subcollections}</b></li>` : '';
  return `<p class="hint">Fecha del backup: ${esc(summary.exportedAt)}</p><ul class="backup-summary">${rows}${sub}</ul>`;
}

function openRestore() {
  if (app.role !== 'admin') return;
  let parsed = null;
  openSheet(`
    <h3>Cargar base de datos desde un backup</h3>
    <p class="backup-warn">Los datos de ahora se reemplazan por los del archivo. No se puede deshacer.</p>
    <label class="field"><span>Archivo de backup (.json o .txt)</span><input id="backup-file" type="file" accept="application/json,.json,text/plain,.txt"></label>
    <div id="backup-summary"></div>
    <p class="backup-status" id="backup-status" aria-live="polite"></p>
    <p class="err" id="backup-err"></p>
    <div class="menu">
      <button type="button" class="btn danger" id="backup-apply" disabled>Reemplazar los datos actuales</button>
      <button type="button" class="btn" id="backup-continue" hidden>Continuar la carga</button>
      <button type="button" class="btn ghost" data-close>Cerrar</button>
    </div>`);
  const fileInput = $('#backup-file');
  const apply = $('#backup-apply');
  const resumeBtn = $('#backup-continue');
  let resumeId = '';
  let resumeDone = null;
  let waking = false;
  let wakeLock = null;
  const holdScreen = async () => {
    try {
      if (navigator.wakeLock?.request) wakeLock = await navigator.wakeLock.request('screen');
    } catch { /* el navegador no deja mantener la pantalla */ }
  };
  const onVisible = () => { if (waking && document.visibilityState === 'visible') holdScreen(); };
  const startLoad = (continuing) => {
    if (!parsed?.ok) return;
    apply.disabled = true;
    if (resumeBtn) resumeBtn.disabled = true;
    fileInput.disabled = true;
    const status = $('#backup-status');
    status.className = 'backup-status';
    status.textContent = backupProgressText(0, 0);
    $('#backup-err').textContent = '';
    const payload = parsed.backup;
    const trial = isTrialPage();
    if (!continuing) clearTrialResume();
    const doneKeys = continuing && resumeDone ? new Set(resumeDone) : new Set();
    let shown = doneKeys.size;
    if (trial) {
      waking = true;
      holdScreen();
      document.addEventListener('visibilitychange', onVisible);
    }
    const finishWake = () => {
      waking = false;
      document.removeEventListener('visibilitychange', onVisible);
      try { wakeLock?.release(); } catch { /* ya se soltó */ }
      wakeLock = null;
    };
    app.store.importDatabase(payload, ({ done, total }) => {
      if (!status.isConnected || status.classList.contains('backup-ok')) return;
      shown = Math.max(shown, done);
      status.textContent = backupProgressText(shown, total);
    }, trial ? {
      skipKeys: doneKeys,
      onDone: (key) => {
        doneKeys.add(key);
        if (doneKeys.size % 25 === 0) writeTrialResume(resumeId, doneKeys);
      },
    } : undefined).then((summary) => {
      finishWake();
      const partial = trialBackupResultText(summary?.failures);
      if (partial) {
        if (trial) writeTrialResume(resumeId, doneKeys);
        status.className = 'backup-status';
        status.textContent = '';
        const err = $('#backup-err');
        err.style.whiteSpace = 'pre-line';
        err.textContent = partial;
        apply.disabled = false;
        fileInput.disabled = false;
        if (resumeBtn) resumeBtn.disabled = false;
        toast(partial, 7000);
        return;
      }
      if (trial) clearTrialResume();
      status.className = 'backup-status backup-ok';
      status.textContent = BACKUP_LOADED_OK;
      apply.hidden = true;
      if (resumeBtn) resumeBtn.hidden = true;
      toast(BACKUP_LOADED_OK, 0);
    }).catch((error) => {
      finishWake();
      if (trial) writeTrialResume(resumeId, doneKeys);
      apply.disabled = false;
      if (resumeBtn) resumeBtn.disabled = false;
      fileInput.disabled = false;
      status.textContent = '';
      status.className = 'backup-status';
      const msg = backupSurfaceMessage(error, 'No se pudo cargar el backup.');
      $('#backup-err').textContent = msg;
      toast(msg, 7000);
    });
  };
  fileInput.onchange = () => {
    const file = fileInput.files?.[0];
    parsed = null;
    apply.disabled = true;
    $('#backup-summary').innerHTML = '';
    $('#backup-err').textContent = '';
    const status = $('#backup-status');
    status.textContent = '';
    status.className = 'backup-status';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = parseBackup(String(reader.result || ''));
      if (!result.ok) { $('#backup-err').textContent = result.error; return; }
      parsed = result;
      parsed.rawText = String(reader.result || '');
      $('#backup-summary').innerHTML = backupSummaryHtml(result.summary);
      apply.disabled = false;
      resumeId = isTrialPage() ? trialResumeId(parsed.rawText) : '';
      resumeDone = resumeId ? readTrialResume(resumeId) : null;
      if (resumeBtn) {
        resumeBtn.hidden = !(resumeDone && resumeDone.size);
        resumeBtn.textContent = resumeDone?.size ? `Continuar la carga (${resumeDone.size} ya hechos)` : 'Continuar la carga';
      }
    };
    reader.onerror = () => { $('#backup-err').textContent = 'No se pudo leer el archivo.'; };
    reader.readAsText(file);
  };
  apply.onclick = () => startLoad(false);
  if (resumeBtn) resumeBtn.onclick = () => startLoad(true);
}

async function openBackup() {
  if (app.role !== 'admin') return;
  const { DRIVE_FOLDER, driveClientId, loadGis, requestDriveToken, uploadBackupToDrive } = await driveApi();
  const driveId = driveClientId(appConfig);
  openSheet(`
    <h3>Hacer backup</h3>
    <p class="hint">Un archivo JSON con partidos, jugadores, plantel, notas de jugadores, pagos, sedes, precios, confirmaciones, teléfonos, saldos, compensaciones, el registro, acceso al WhatsApp y fichas unidas.</p>
    <div class="menu">
      <button type="button" class="btn primary" id="backup-download">Guardar en el celular</button>
      <button type="button" class="btn" id="backup-drive">Guardar en Google Drive</button>
      <button type="button" class="btn ghost" data-close>Cerrar</button>
    </div>
    <p class="hint" id="backup-drive-hint">${driveId
      ? `Drive: se sube a tu Google Drive, carpeta «${esc(DRIVE_FOLDER)}». La primera vez Google pide permiso.`
      : 'Drive: se abre el menú del teléfono; elegí «Drive». Si no hay menú, se descarga el archivo.'}</p>`);
  // El archivo se arma al abrir: compartir y el permiso de Google tienen que salir del toque, sin esperas largas.
  let ready = null;
  const prepare = () => { ready = currentBackupFile(); ready.catch(() => { ready = null; }); return ready; };
  prepare();
  if (driveId) loadGis().catch(() => {});
  $('#backup-download').onclick = () => {
    (ready || prepare()).then(({ filename, text }) => {
      saveBackupFile(filename, text);
      toast('Backup guardado en el celular');
    }).catch(failBackup);
  };
  $('#backup-drive').onclick = () => {
    const pending = ready || prepare();
    if (driveId) {
      // Pedir el permiso ya, dentro del toque (si no, el navegador bloquea la ventana de Google).
      const token = loadGis().then(() => requestDriveToken(driveId, { hint: app.session?.user?.email || '' }));
      Promise.all([pending, token]).then(async ([{ filename, text }, access]) => {
        toast('Subiendo a Google Drive…', 0);
        await uploadBackupToDrive({ token: access, filename, text });
        toast(`Backup guardado en Google Drive («${DRIVE_FOLDER}»)`, 4500);
        prepare();
      }).catch(async (error) => {
        if (error?.code === 'drive/cancelled') { toast('No se guardó en Drive'); return; }
        console.error(error);
        try {
          const { filename, text } = await pending;
          const how = await shareBackupFile(filename, text);
          const why = error?.code === 'drive/403' ? 'Drive no dejó subir (¿API de Drive sin habilitar?)' : error?.code === 'drive/denied' ? 'Google no dio permiso' : 'No se pudo subir a Drive';
          if (how === 'shared') toast(`${why}: elegí Drive en el menú`, 5000);
          else if (how === 'downloaded') toast(`${why}: se descargó el archivo`, 5000);
        } catch (fail) { failBackup(fail); }
      });
      return;
    }
    pending.then(async ({ filename, text }) => {
      const how = await shareBackupFile(filename, text);
      if (how === 'shared') toast('Elegí Drive en el menú para guardarlo');
      else if (how === 'downloaded') toast('Este teléfono no abre el menú. Se descargó el archivo: subilo a Drive');
    }).catch(failBackup);
  };
}

/** v293b: organizadores con jugadores en este partido (a mano o por su enlace; confirmados, pendientes o en espera). */
function accessLockedOrganizers(m) {
  if (!m?.id) return [];
  return organizersWithPlayers({ match: m, players: app.players, staff: staffUsers(app.users) })
    .filter((item) => canAdd(m, item.uid));
}

function accessEditor(m) {
  const me = actor();
  if (m && !canEditAccess(m, me.uid)) return '';
  const staff = staffUsers(app.users);
  const locked = new Map(accessLockedOrganizers(m).map((item) => [item.uid, item]));
  const people = staff.some((user) => user.uid === me.uid) ? staff : [...staff, { uid: me.uid, name: me.name, role: app.role, active: true }];
  const viewers = new Set(Array.isArray(m?.viewers) && m.viewers.length && !m.viewers.includes('*') ? m.viewers : people.map((user) => user.uid));
  const adders = new Set(Array.isArray(m?.adders) && m.adders.length && !m.adders.includes('*') ? m.adders : people.map((user) => user.uid));
  const limits = new Map((m?.limits || []).map((row) => [row.uid, row.max]));
  const solo = m?.solo === true;
  const rows = people.map((user) => {
    const mine = user.uid === me.uid;
    return `<div class="access-person" data-person="${esc(user.uid)}">
      <span class="who">${esc(user.name)}${user.role === 'admin' ? ' · admin' : ''}</span>
      <label><input type="checkbox" data-view="${esc(user.uid)}" ${viewers.has(user.uid) || mine ? 'checked' : ''} ${mine ? 'disabled' : ''}> Ve</label>
      <label><input type="checkbox" data-add="${esc(user.uid)}" ${adders.has(user.uid) || mine ? 'checked' : ''} ${mine ? 'disabled' : ''}> Anota</label>
      <label class="limit">Límite <input data-limit="${esc(user.uid)}" inputmode="numeric" value="${limits.has(user.uid) ? esc(String(limits.get(user.uid))) : ''}" placeholder="—"></label>
      ${locked.has(user.uid) ? `<p class="hint access-lock-note" data-lock-note="${esc(user.uid)}">Ya tiene ${locked.get(user.uid).count === 1 ? '1 jugador anotado' : `${locked.get(user.uid).count} jugadores anotados`} en este partido: no se le puede sacar el permiso.</p>` : ''}
    </div>`;
  }).join('');
  return `<fieldset class="access-box" id="match-access">
    <legend>Quién entra</legend>
    <label class="checkline"><input type="checkbox" id="match-solo" ${solo ? 'checked' : ''}> Solo yo: nadie más lo ve, tampoco el admin</label>
    <p class="err" id="access-lock-msg" role="alert" hidden></p>
    <div id="match-access-fields" ${solo ? 'hidden' : ''}>
      <p class="hint">Marcar qué organizadores pueden ver el partido y anotar jugadores. 'Límite' es el máximo de jugadores (titulares + espera) que puede anotar ese organizador. Si se deja vacío no hay límite.</p>
      ${rows || '<p class="hint">Todavía no hay otras cuentas.</p>'}
    </div>
  </fieldset>`;
}

function readAccessForm() {
  const solo = !!$('#match-solo')?.checked;
  const viewerIds = [...document.querySelectorAll('[data-view]')].filter((el) => el.checked).map((el) => el.dataset.view);
  const adderIds = [...document.querySelectorAll('[data-add]')].filter((el) => el.checked).map((el) => el.dataset.add);
  const limits = [...document.querySelectorAll('[data-limit]')].map((el) => ({ uid: el.dataset.limit, max: el.value.trim() === '' ? null : Number(el.value) }));
  return buildAccess({ solo, viewerIds, adderIds, limits, staff: staffUsers(app.users), creator: actor() });
}

/** v293b: si lo que se armó en el formulario le saca el permiso a un organizador con jugadores. */
function accessFormBlock(m) {
  if (!m?.id || !$('#match-access')) return null;
  return accessChangeBlock({ match: m, access: readAccessForm(), players: app.players, staff: staffUsers(app.users) });
}

function bindAccessForm(m) {
  const solo = $('#match-solo');
  const fields = $('#match-access-fields');
  if (!solo || !fields) return;
  const notice = $('#access-lock-msg');
  const guard = (e) => {
    const target = e.target;
    if (!target || target.type !== 'checkbox') return;
    const block = accessFormBlock(m);
    if (block) {
      // Se deshace el cambio y se avisa por qué.
      target.checked = !target.checked;
      if (notice) { notice.textContent = block.text; notice.hidden = false; }
    } else if (notice) { notice.hidden = true; }
  };
  const sync = () => {
    fields.hidden = solo.checked;
    fields.querySelectorAll('input').forEach((el) => { el.disabled = solo.checked || el.dataset.view === actor().uid || el.dataset.add === actor().uid; });
    fields.querySelectorAll('[data-view]').forEach((view) => {
      const add = fields.querySelector(`[data-add="${view.dataset.view}"]`);
      const limit = fields.querySelector(`[data-limit="${view.dataset.view}"]`);
      if (!view.checked && add && add.dataset.add !== actor().uid) { add.checked = false; add.disabled = true; }
      if (view.checked && add && !solo.checked && add.dataset.add !== actor().uid) add.disabled = false;
      if (limit) limit.disabled = solo.checked || !(add && add.checked);
    });
  };
  solo.addEventListener('change', guard);
  fields.addEventListener('change', guard);
  solo.addEventListener('change', sync);
  fields.addEventListener('change', sync);
  sync();
}

function venueOptions(match) {
  const choices = venueChoices(app.venues, { unreadable: !!app.venuesError, currentId: match?.venueId || '' });
  const selected = match?.venueId && choices.some((item) => item.id === match.venueId)
    ? match.venueId
    : defaultVenueId(app.venues, { unreadable: !!app.venuesError });
  return { choices, selected };
}

function openVenues() {
  const rows = [...(app.venues || [])].sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || String(a.name).localeCompare(String(b.name), 'es'));
  const list = rows.length ? rows : venueChoices([], { unreadable: true });
  openSheet(`
    <h3>Sedes</h3>
    <p class="hint">Aparecen al armar un partido. Desactivar la saca de los partidos nuevos. Los que ya la usan siguen mostrándola. No se borra.</p>
    ${app.venuesError ? `<p class="hint" id="venues-error">${esc(app.venuesError)}</p>` : ''}
    <ul class="slots" id="venue-list">${list.map((venue) => `
      <li class="slot" data-venue="${esc(venue.id)}">
        <div class="who">
          <div class="name">${esc(venue.name)}</div>
          <div class="sub">${venue.active === false ? 'Inactiva' : 'Activa'}</div>
        </div>
        <button type="button" class="btn" data-venue-edit="${esc(venue.id)}">Editar</button>
        <button type="button" class="btn" data-venue-active="${esc(venue.id)}">${venue.active === false ? 'Activar' : 'Desactivar'}</button>
      </li>`).join('')}</ul>
    <form id="venue-form" novalidate>
      <label class="field"><span>Nueva sede</span><input name="name" maxlength="80" autocomplete="off" placeholder="Ej: Club Norte"></label>
      <div class="err" id="venue-err"></div>
      <div class="sheet-actions"><button type="button" class="btn" id="venues-back">Volver</button><button class="btn primary" type="submit">Agregar sede</button></div>
    </form>`);
  $('#venues-back').onclick = () => openSettings();
  $('#venue-form').onsubmit = (e) => {
    e.preventDefault();
    const name = e.target.name.value;
    Promise.resolve(app.store.addVenue(name)).then(() => { toast('Sede agregada'); openVenues(); }).catch((error) => {
      $('#venue-err').textContent = isVenueDenied(error) ? VENUES_DENIED_WRITE : saveErrorText(error, error?.message || 'No se pudo guardar');
    });
  };
  $('#venue-list').onclick = async (e) => {
    const edit = e.target.closest('[data-venue-edit]');
    if (edit) {
      const venue = (app.venues || []).find((item) => item.id === edit.dataset.venueEdit) || list.find((item) => item.id === edit.dataset.venueEdit);
      if (venue) openVenueEdit(venue);
      return;
    }
    const toggle = e.target.closest('[data-venue-active]');
    if (!toggle) return;
    const venue = (app.venues || []).find((item) => item.id === toggle.dataset.venueActive);
    if (!venue) return;
    const next = venue.active === false;
    if (!next && !(await askConfirm(`¿Desactivar ${venue.name}? Los partidos que ya la usan la siguen mostrando.`, { danger: true }))) return;
    Promise.resolve(app.store.updateVenue(venue.id, { active: next })).then(() => openVenues()).catch((error) => {
      toast(isVenueDenied(error) ? VENUES_DENIED_WRITE : (error?.message || 'No se pudo cambiar'));
    });
  };
}

function openVenueEdit(venue) {
  openSheet(`
    <form id="venue-edit" novalidate>
      <h3>Editar sede</h3>
      <label class="field"><span>Nombre</span><input name="name" maxlength="80" required autocomplete="off" value="${esc(venue.name)}"></label>
      <div class="err" id="venue-err"></div>
      <div class="sheet-actions"><button type="button" class="btn" id="venue-edit-back">Volver</button><button class="btn primary" type="submit">Guardar</button></div>
    </form>`);
  $('#venue-edit-back').onclick = () => openVenues();
  $('#venue-edit').onsubmit = (e) => {
    e.preventDefault();
    Promise.resolve(app.store.updateVenue(venue.id, { name: e.target.name.value })).then(() => { toast('Sede actualizada'); openVenues(); }).catch((error) => {
      $('#venue-err').textContent = isVenueDenied(error) ? VENUES_DENIED_WRITE : saveErrorText(error, error?.message || 'No se pudo guardar');
    });
  };
}

/* Agregar / editar partido */
function openMatchForm(m) {
  // El detalle no cambia al destildar «Visible para los jugadores», así que
  // el botón de editar puede seguir con el partido viejo. Se lee el actual.
  if (m?.id) m = matchById(m.id) || m;
  const today = todayISO();
  const editingAccess = !m || canEditAccess(m, actor().uid);
  const venues = venueOptions(m);
  const perTeam = perTeamOf(m);
  const courtMatch = String(m?.court || '').trim().match(/^(?:cancha\s*)?(\d+)$/i);
  let courtNum = courtMatch && Number(courtMatch[1]) > 0 ? Number(courtMatch[1]) : 0;
  openSheet(`
    <form id="match-form" novalidate>
      <h3>${m ? 'Editar partido' : 'Agregar partido'}</h3>
      <p class="hint" id="match-size-hint">Fútbol ${perTeam} contra ${perTeam} (${capacityFor(perTeam)} jugadores)</p>
      <label class="field"><span>Sede</span><select name="venue" id="match-venue" required>${venues.choices.map((item) => `<option value="${esc(item.id)}"${item.id === venues.selected ? ' selected' : ''}>${esc(item.name)}${item.active === false ? ' (inactiva)' : ''}</option>`).join('')}</select></label>
      <label class="field"><span>Jugadores por equipo</span><select name="perTeam" id="match-per-team">${perTeamOptions().map((n) => `<option value="${n}"${n === perTeam ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
      <div class="row">
        <label class="field"><span>Fecha</span><input type="date" name="date" required min="${m ? '' : today}" value="${esc(m ? m.date : today)}"></label>
        <label class="field"><span>Hora</span><input type="time" name="time" required value="${esc(m ? m.time : '21:00')}"></label>
      </div>
      <div class="field"><span>N° de cancha (opcional)</span>
        <div class="stepper court-stepper" id="match-court-stepper">
          <button type="button" class="btn" id="match-court-dec" aria-label="Bajar número de cancha"${courtNum <= 0 ? ' disabled' : ''}>−</button>
          <span class="val" id="match-court-val" data-court-num="${courtNum}" aria-live="polite" aria-label="${courtNum > 0 ? `Cancha ${courtNum}` : 'Sin asignar'}">${courtNum > 0 ? courtNum : ''}</span>
          <button type="button" class="btn" id="match-court-inc" aria-label="Subir número de cancha">+</button>
        </div>
        <input type="hidden" name="court" id="match-court-input" value="${courtNum > 0 ? courtNum : ''}">
      </div>
      <label class="field"><span>Valor del partido</span><input name="price" id="match-price-input" inputmode="numeric" autocomplete="off" value="${priceOfMatch(m, livePrices())}"></label>
            <fieldset class="comp-choice" id="match-split">
        <legend>¿Cómo reparten ganancias?</legend>
        <label class="checkline"><input type="radio" name="splitMode" id="match-split-equal" value="equal"${splitModeOf(m) === 'equal' ? ' checked' : ''}><span>El total del partido en partes iguales</span></label>
        <label class="checkline"><input type="radio" name="splitMode" id="match-split-signed" value="signed"${splitModeOf(m) === 'signed' ? ' checked' : ''}><span>Cada uno la cantidad que anotó</span></label>
      </fieldset>
      <label class="field"><span>Nota (opcional)</span><input type="text" name="note" maxlength="300" value="${esc(m?.note || '')}"></label>
      <label class="checkline"><input type="checkbox" name="playerVisible" id="match-player-visible"${!m || m.playerVisible !== false ? ' checked' : ''}><span>Visible para los jugadores en Autoservicio</span></label>
      <label class="checkline"><input type="checkbox" name="toConfirm" id="match-to-confirm"${m?.toConfirm === true ? ' checked' : ''}><span>A confirmar</span></label>
      ${editingAccess ? accessEditor(m) : ''}
      <div class="field"><div class="err" id="mf-err"></div></div>
      <div class="sheet-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary" type="submit">${m ? 'Guardar' : 'Crear'}</button></div>
    </form>`);
  bindAccessForm(m);
  const perSelect = $('#match-per-team');
  const paintSize = () => {
    const n = Number(perSelect.value);
    $('#match-size-hint').textContent = `Fútbol ${n} contra ${n} (${capacityFor(n)} jugadores)`;
  };
  perSelect.addEventListener('change', paintSize);
  const paintCourt = () => {
    const val = $('#match-court-val');
    const dec = $('#match-court-dec');
    const hidden = $('#match-court-input');
    if (val) {
      val.textContent = courtNum > 0 ? String(courtNum) : '';
      val.dataset.courtNum = String(courtNum);
      val.setAttribute('aria-label', courtNum > 0 ? `Cancha ${courtNum}` : 'Sin asignar');
    }
    if (dec) dec.disabled = courtNum <= 0;
    if (hidden) hidden.value = courtNum > 0 ? String(courtNum) : '';
  };
  if ($('#match-court-dec')) $('#match-court-dec').onclick = () => { if (courtNum > 0) { courtNum -= 1; paintCourt(); } };
  if ($('#match-court-inc')) $('#match-court-inc').onclick = () => { courtNum += 1; paintCourt(); };
  $('#match-form').onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const data = { date: f.get('date'), time: f.get('time'), note: String(f.get('note') || '').trim() };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data.date) || !/^\d{2}:\d{2}$/.test(data.time)) { $('#mf-err').textContent = 'Completá fecha y hora.'; return; }
    const picked = venueOptions(m).choices.find((item) => item.id === String(f.get('venue') || ''));
    if (!picked) { $('#mf-err').textContent = 'Elegí una sede.'; return; }
    const team = Number(f.get('perTeam'));
    if (!perTeamOptions().includes(team)) { $('#mf-err').textContent = 'Elegí cuántos jugadores por equipo.'; return; }
    data.venueId = picked.id;
    data.venueName = picked.name;
    data.perTeam = team;
    data.capacity = capacityFor(team);
    data.court = cleanCourt(f.get('court'));
    const price = parsePriceInput(f.get('price'));
    if (!price.ok) { $('#mf-err').textContent = price.error; return; }
    data.price = price.amount;
    data.splitMode = f.get('splitMode') === 'signed' ? 'signed' : 'equal';
    const visibleBox = e.target.querySelector('#match-player-visible');
    data.playerVisible = visibleBox ? visibleBox.checked === true : false;
    const toConfirmBox = e.target.querySelector('#match-to-confirm');
    data.toConfirm = toConfirmBox ? toConfirmBox.checked === true : false;
    const dup = app.matches.find((x) => x.date === data.date && x.time === data.time && x.id !== m?.id);
    if (dup && !(await askConfirm('Ya hay un partido ese día a esa hora. ¿Agregarlo igual?'))) return;
    const lockBlock = editingAccess ? accessFormBlock(m) : null;
    if (lockBlock) { $('#mf-err').textContent = lockBlock.text; return; }
    if (editingAccess) data.access = readAccessForm();
    closeSheet();
    if (splitNear([{ date: data.date }]).later.length) rememberLater(true);
    if (m) run(app.store.updateMatch(m.id, data, app.who), 'Partido actualizado');
    else run(app.store.addMatch({ ...data, source: 'manual' }, app.who), 'Partido agregado');
  };
}

/* Importar desde texto */
function openImport(prevText = '') {
  openSheet(`
    <h3>Importar desde texto</h3>
    <p class="hint">Pegá uno o varios mensajes del grupo de WhatsApp. Detectamos expresiones como “jueves 22/10 21hs”, “miércoles 20:00” o “mañana 19 hs”, y te mostramos una vista previa antes de guardar.</p>
    <label class="field"><span>Mensaje</span><textarea id="imp-text" autofocus placeholder="Ej: Muchachos, se arma el jueves 22/10 21hs ⚽">${esc(prevText)}</textarea></label>
    <label class="field"><span>Fecha del mensaje <small class="muted">(para “hoy”, “mañana”, “jueves”…)</small></span><input type="date" id="imp-ref" value="${todayISO()}"></label>
    <div class="sheet-actions"><button class="btn" data-close>Cancelar</button><button class="btn primary" id="imp-parse">Analizar</button></div>`);
  $('#imp-parse').onclick = async () => {
    const text = $('#imp-text').value;
    const { parseMatchesFromText } = await import('./parser.js');
    const found = parseMatchesFromText(text, { refDate: $('#imp-ref').value || todayISO() });
    openImportPreview(text, found);
  };
}
function openImportPreview(text, found) {
  const today = todayISO();
  const items = found.map((f) => {
    const exists = app.matches.some((m) => m.date === f.date && m.time === f.time);
    const past = f.date < today;
    return { ...f, exists, past, on: !exists && !past && !!f.time };
  });
  openSheet(`
    <h3>Vista previa</h3>
    ${items.length ? `<p class="hint">Encontramos ${items.length} partido${items.length > 1 ? 's' : ''}. Revisá fecha y hora, y destildá los que no quieras importar.</p>
    <label class="checkline" id="imp-solo-line"><input type="checkbox" id="imp-solo" checked> Solo yo: nadie más lo ve, tampoco el admin</label>` :
      '<p class="hint">No encontramos fechas ni horarios en el texto. Probá con algo como “jueves 22/10 21hs”.</p>'}
    <ul class="preview" id="imp-list">${items.map((it, i) => `
      <li class="${it.on ? '' : 'off'}" data-i="${i}">
        <div class="top"><input type="checkbox" ${it.on ? 'checked' : ''} aria-label="Importar"><b class="lbl">${esc(capitalize(labelDate(it.date)))} · ${esc(it.time || '--:--')} hs</b></div>
        <div class="row"><input type="date" value="${it.date}" aria-label="Fecha"><input type="time" value="${it.time}" aria-label="Hora"></div>
        ${it.warning ? `<div class="warn">⚠️ ${esc(it.warning)}</div>` : ''}
        ${it.exists ? '<div class="warn">Ya existe un partido en ese horario</div>' : ''}
        ${it.past ? '<div class="warn">La fecha ya pasó</div>' : ''}
        <div class="src">“${esc(it.source)}”</div>
      </li>`).join('')}</ul>
    <div class="sheet-actions"><button class="btn" id="imp-back">Volver</button>${items.length ? '<button class="btn primary" id="imp-save">Importar</button>' : ''}</div>`);
  $('#imp-back').onclick = () => openImport(text);
  const list = $('#imp-list');
  const sync = (li) => {
    const it = items[li.dataset.i];
    const [cb, d, t] = li.querySelectorAll('input');
    it.on = cb.checked; it.date = d.value; it.time = t.value;
    li.classList.toggle('off', !it.on);
    if (it.date) li.querySelector('.lbl').textContent = `${capitalize(labelDate(it.date))} · ${it.time || '--:--'} hs`;
    updateSave();
  };
  const updateSave = () => {
    const btn = $('#imp-save'); if (!btn) return;
    const n = items.filter((i) => i.on && i.date && i.time).length;
    btn.disabled = n === 0; btn.textContent = n ? `Importar ${n}` : 'Importar';
  };
  list.addEventListener('input', (e) => sync(e.target.closest('li')));
  list.addEventListener('change', (e) => sync(e.target.closest('li')));
  updateSave();
  const save = $('#imp-save');
  if (save) save.onclick = () => {
    const sel = items.filter((i) => i.on && i.date && i.time);
    if (!sel.length) return;
    if (sel.some((item) => splitNear([{ date: item.date }]).later.length)) rememberLater(true);
    const access = importAccess(actor(), $('#imp-solo')?.checked !== false);
    closeSheet();
    run(app.store.addMatches(sel.map((s) => ({ date: s.date, time: s.time, note: '', source: 'texto', sourceText: s.source, perTeam: 7, venueId: defaultVenueId(app.venues, { unreadable: !!app.venuesError }), venueName: venueLabel({ venueId: defaultVenueId(app.venues, { unreadable: !!app.venuesError }) }, app.venues), access })), app.who),
      `${sel.length} partido${sel.length > 1 ? 's' : ''} importado${sel.length > 1 ? 's' : ''}`);
  };
}

function readTextFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('read'));
    reader.readAsText(file);
  });
}

function playedDuplicate(item) {
  const seen = new Set();
  for (const match of [...(app.matches || []), ...(app.history || [])]) {
    if (!match?.id || seen.has(match.id)) continue;
    seen.add(match.id);
    if (match.date === item.date && (match.time || '') === item.time && matchVenueId(match) === DEFAULT_VENUE_ID) return match;
  }
  return null;
}

function importedPlayerFields(raw) {
  const phone = raw.phone ? canonicalPhone(raw.phone) : '';
  const byPhone = phone ? rosterByPhone(app.roster, phone) : null;
  const folded = foldText(raw.name);
  const byName = !byPhone && folded
    ? app.roster.find((person) => foldText(person.name) === folded || (person.shortName && foldText(person.shortName) === folded))
    : null;
  const person = byPhone || byName;
  if (!person) return { name: raw.name, phone };
  return {
    name: person.name,
    shortName: person.shortName || '',
    phone: person.phone || '',
    rosterId: person.id,
    phoneKey: person.phoneKey || '',
    hasPhone: person.hasPhone === true,
    phoneShared: person.phoneShared === true,
  };
}

function openHistoryImport(prevText = '') {
  openSheet(`
    <h3>Importar partidos desde texto</h3>
    <p class="hint">Pegá una lista con la fecha y la hora en el encabezado y los jugadores numerados. Si hay varios, separalos con otro encabezado. Quedan como partidos ya jugados.</p>
    <label class="field"><span>Texto</span><textarea id="hist-imp-text" placeholder="Ej: Jueves 16/10 21hs&#10;1. Juan Pérez&#10;2. Ana Gómez">${esc(prevText)}</textarea></label>
    <label class="field"><span>O un archivo .txt</span><input type="file" id="hist-imp-file" accept=".txt,text/plain"></label>
    <div class="sheet-actions"><button type="button" class="btn" data-close>Cancelar</button><button type="button" class="btn primary" id="hist-imp-next">Ver</button></div>`);
  $('#hist-imp-file').onchange = () => {
    const file = $('#hist-imp-file').files?.[0];
    if (!file) return;
    readTextFile(file).then((text) => { $('#hist-imp-text').value = text; }).catch(() => toast('No se pudo leer el archivo'));
  };
  $('#hist-imp-next').onclick = async () => {
    const text = $('#hist-imp-text').value;
    const { parsePlayedMatchesFromText } = await import('./parser.js');
    openHistoryImportPreview(text, parsePlayedMatchesFromText(text, { now: new Date() }));
  };
}

function openHistoryImportPreview(text, found) {
  const items = (found || []).map((item) => ({ ...item, duplicate: !!playedDuplicate(item), on: !playedDuplicate(item) }));
  const cards = items.map((item, i) => {
    const names = item.players.length ? item.players.map((player) => player.name).join(', ') : 'Sin jugadores';
    return `<li data-i="${i}">
      <div class="top"><input type="checkbox" ${item.on ? 'checked' : ''} ${item.duplicate ? 'disabled' : ''} aria-label="Importar partido"><b class="lbl">${esc(numericDate(item.date))} · ${esc(shortHour(item.time) || item.time)}</b></div>
      <div class="sub">Polideportivo Colegiales</div>
      <div class="sub">${esc(names)}</div>
      ${item.duplicate ? '<div class="err">Ya hay un partido a esa hora en Polideportivo Colegiales.</div>' : ''}
    </li>`;
  }).join('');
  openSheet(`
    <h3>Vista previa</h3>
    ${items.length ? `<ul class="import-preview" id="hist-imp-list">${cards}</ul>` : '<p class="hint">No encontré partidos con fecha, hora y una lista de jugadores.</p>'}
    <div class="sheet-actions"><button type="button" class="btn" id="hist-imp-back">Volver</button>${items.some((item) => item.on) ? '<button type="button" class="btn primary" id="hist-imp-save">Importar</button>' : ''}</div>`);
  const back = $('#hist-imp-back');
  if (back) back.onclick = () => openHistoryImport(text);
  const list = $('#hist-imp-list');
  if (list) list.addEventListener('change', (e) => {
    const li = e.target.closest('li');
    if (!li) return;
    items[Number(li.dataset.i)].on = e.target.checked && !items[Number(li.dataset.i)].duplicate;
  });
  const save = $('#hist-imp-save');
  if (save) save.onclick = () => {
    const chosen = items.filter((item) => item.on && !item.duplicate);
    if (!chosen.length) return;
    closeSheet();
    run((async () => {
      let n = 0;
      for (const item of chosen) {
        if (playedDuplicate(item)) continue;
        const id = await app.store.addMatch({
          date: item.date,
          time: item.time,
          note: '',
          source: 'texto',
          sourceText: item.source || text.slice(0, 140),
          perTeam: 7,
          venueId: DEFAULT_VENUE_ID,
          venueName: DEFAULT_VENUE_NAME,
          access: publicAccess(actor()),
        }, app.who);
        const match = matchById(id) || { id, date: item.date, time: item.time, capacity: 14, venueId: DEFAULT_VENUE_ID };
        for (const raw of item.players) {
          let pid = '';
          try { pid = await app.store.addPlayer(match, importedPlayerFields(raw), app.who, { forceMain: true }); } catch (error) {
            if (error?.code === 'overlap') { toast(`${raw?.name || 'Jugador'}: ${error.message}`); continue; }
            throw error;
          }
          await applyAutoCredit(pid);
        }
        n += 1;
      }
      toast(n ? `${n} partido${n === 1 ? '' : 's'} en el historial` : 'Esos partidos ya estaban');
    })());
  };
}

/* ───────── plantel (Jugadores) ───────── */
function rosterPersonDebt(person) {
  return playerDebt({
    person,
    players: app.players, roster: app.roster,
    matches: knownMatches(),
    prices: livePrices(),
    organizer: actor(),
    playedOnly: true,
    ...rosterGate(),
  });
}

function applyWordCap(el) {
  const next = capitalizeWords(el.value);
  if (next === el.value) return;
  const start = el.selectionStart;
  const end = el.selectionEnd;
  el.value = next;
  try { if (start != null && end != null) el.setSelectionRange(start, end); } catch { /* el navegador puede rechazar el rango */ }
}
function bindWordCapitals() {
  document.addEventListener('compositionstart', (event) => {
    if (event.target?.dataset?.capWords === '1') event.target.dataset.composing = '1';
  });
  document.addEventListener('compositionend', (event) => {
    const el = event.target;
    if (el?.dataset?.capWords !== '1') return;
    delete el.dataset.composing;
    applyWordCap(el);
  });
  document.addEventListener('input', (event) => {
    const el = event.target;
    if (el?.dataset?.capWords !== '1' || el.dataset.composing === '1') return;
    applyWordCap(el);
  });
}
bindWordCapitals();

function bindComposedSearch(input, apply) {
  if (!input || input.dataset.composed === '1') return;
  input.dataset.composed = '1';
  let composing = false;
  input.addEventListener('compositionstart', () => { composing = true; });
  input.addEventListener('compositionend', () => {
    composing = false;
    apply();
  });
  input.addEventListener('input', () => {
    if (composing) return;
    apply();
  });
}

function rosterDebtBox(person) {
  const debt = rosterPersonDebt(person);
  if (!(debt.total > 0)) return '';
  const open = app.rosterDebtOpen?.has(person.id) === true;
  const rows = debt.rows.map((row) => {
    const when = [numericDate(row.date), shortHour(row.time)].filter(Boolean).join(' · ');
    return `<li><button type="button" class="owe-player" data-roster-debt="${esc(person.id)}" data-debt-player="${esc(row.playerId)}" data-debt-match="${esc(row.matchId)}"><span>${esc(when || row.text)}</span><b>${esc(formatARS(row.owed))}</b></button></li>`;
  }).join('');
  return `<div class="owe-box${open ? ' open' : ''}" id="roster-debt-${esc(person.id)}">
    <button type="button" class="owe-toggle" data-roster-debt-toggle="${esc(person.id)}" aria-expanded="${open ? 'true' : 'false'}" aria-label="${open ? 'Ocultar lo que me debe' : 'Ver lo que me debe'}">
      <span>Me debe: <b>${esc(formatARS(debt.total))}</b></span>
      <svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
    </button>
    <ul class="owe-list"${open ? '' : ' hidden'}>${rows}</ul>
  </div>`;
}

function rosterQuery() {
  // Tras un alta la búsqueda queda vacía. No se lee el input: al cerrar la
  // hoja el texto anterior puede volver y dejar la lista sin nadie.
  if (app.rosterQueryPinned) return '';
  const live = $('#roster-q');
  if (live) return live.value;
  return app.rosterQuery || '';
}

/** El texto que había antes de guardar no vuelve a filtrar. Una búsqueda nueva sí. */
function releasePinnedRosterQuery(input) {
  if (!app.rosterQueryPinned) return;
  const value = String(input?.value || '');
  const blocked = String(app.rosterClearedText || '');
  if (value && value !== blocked) {
    app.rosterQueryPinned = false;
    app.rosterClearedText = '';
    return;
  }
  if (input && value) input.value = '';
  app.rosterQuery = '';
}

/** v316: dato extra en el renglón según el orden o el filtro (partidos jugados o nivel). */
function rosterExtraHtml(person, { filters, counts } = {}) {
  if (counts && sortsByPlayed(filters)) {
    const n = counts.get(person.id) || 0;
    // v330: con partidos jugados, el total pasa a la barrita desplegable de abajo (sin repetirlo acá).
    if (n > 0) return '';
    return `<span class="roster-extra" data-roster-played="${n}">${n} ${n === 1 ? 'partido' : 'partidos'}</span>`;
  }
  if (filters && (sortsByLevel(filters) || filters.levelOp)) {
    const level = storedLevel(person.level);
    return `<span class="roster-extra" data-roster-level="${level == null ? '' : level}">${level == null ? 'Sin nivel' : `Nivel ${esc(formatLevel(level))}`}</span>`;
  }
  return '';
}

function rosterRowsHtml(people, extra = {}) {
  return people.map((person) => {
    const locked = !canEditRoster(person, actor());
    const synthetic = person.transferSynthetic === true;
    const fresh = app.rosterRevealId === person.id && Date.now() < (app.rosterRevealUntil || 0) ? ' just-added' : '';
    return `
    <li class="slot${fresh}" data-roster="${esc(person.id)}">
      <button type="button" class="who" data-roster-open="${esc(person.id)}">
        <div class="name${fichaSuspended(person)}">${fichaName(person, person.name)}</div>
        <div class="sub">${rosterExtraHtml(person, extra)}${cleanShortName(person.shortName) ? `<span class="nick">“${esc(cleanShortName(person.shortName))}”</span>` : ''}${person.phone ? esc(displayFromWa(person.phone)) : phoneHidden(person) ? `<span class="private-wa">${esc(PRIVATE_WA_TEXT)}</span>` : 'Sin número'}${locked ? `<span class="edit-lock">${esc(EDIT_LOCK_TEXT)}</span>` : ''}</div>
      </button>
      ${waButton(person)}
      ${synthetic ? '' : `<button type="button" class="more-btn" data-roster-edit="${esc(person.id)}" aria-label="Editar ${esc(person.name)}"${locked && !canEditRosterNick(person, actorWithRole()) ? ' disabled' : ''}>${ICON.edit}</button>
      <button type="button" class="more-btn" data-roster-del="${esc(person.id)}" aria-label="Borrar ${esc(person.name)}">${ICON.trash}</button>`}
      ${rosterDebtBox(person)}
      ${app.rosterTransferLater === true ? rosterTransferBox(person) : ''}
      ${rosterPlayedBox(person, extra)}
    </li>`;
  }).join('');
}

/**
 * v324: filas de «Transfiere después»: todos los que tienen transferencia pendiente en partidos donde
 * participa el organizador con sesión (puede anotar), agendados o no, invitados incluidos.
 * Si la persona tiene ficha se usa esa ficha (así se abre igual que las demás); si no, una fila provisoria.
 */
let rosterTransferMemo = null;
function rosterTransferRows() {
  const me = actor();
  const players = mergeById(app.players || [], app.statsPlayers);
  const matches = mergeById(knownMatches(), app.statsMatches);
  const compensated = compensatedDateSet();
  const refs = [players, matches, app.roster, me.uid, app.compensations];
  if (rosterTransferMemo && refs.every((item, i) => rosterTransferMemo.refs[i] === item)) return rosterTransferMemo.rows;
  // v354: solo los «Transfiere después» que se le deben al organizador con sesión (también el admin),
  // esté o no en su agenda. Antes de la compensación son de «Se anotó con»; después, de quien los cobra.
  const mine = new Map();
  const owedToMe = (player, match) => {
    const amount = pendingTransferOwedTo(player, me, match, amountOwed(player, { players, roster: app.roster, matches, prices: livePrices(), ...rosterGate() }), compensated);
    if (!(amount > 0)) return false;
    mine.set(player.id, amount);
    return true;
  };
  const groups = pendingTransferPeople({ players, matches, roster: app.roster, participates: (match) => canAdd(match, me.uid), include: owedToMe });
  const rows = groups.map((group) => {
    const detail = group.rows.map((row) => {
      const owed = mine.has(row.playerId) ? mine.get(row.playerId) : row.owed;
      return owed === row.owed ? row : { ...row, owed, text: row.text.replace(/ · [^·]*$/, ' · ' + formatARS(owed)) };
    });
    const total = detail.reduce((sum, row) => sum + row.owed, 0);
    const info = { total, rows: detail, playerId: group.player?.id || '', matchId: group.player?.matchId || '' };
    if (group.person) return { ...group.person, transferLater: info };
    const player = group.player || {};
    return {
      id: `xfer:${group.key}`,
      name: listedName(player) || player.name || 'Sin nombre',
      phone: player.phone || '',
      phoneKey: player.phoneKey || '',
      transferLater: info,
      transferSynthetic: true,
    };
  });
  rosterTransferMemo = { refs, rows };
  return rows;
}

/** v330: nombre del organizador de «Se anotó con», igual que el saldo a favor (creditRecipient). */
function playedOrganizerName(player, match) {
  const who = creditRecipient(player, match);
  return { uid: String(who?.uid || ''), name: String(who?.name || '') };
}

/**
 * v330: al ordenar por partidos jugados, barrita con el total y flechita que despliega
 * cuántos partidos jugó con cada organizador. El detalle se calcula solo si está abierta.
 */
function rosterPlayedBox(person, { filters, counts } = {}) {
  if (!counts || !sortsByPlayed(filters) || person?.transferSynthetic === true) return '';
  const n = counts.get(person.id) || 0;
  if (!(n > 0)) return '';
  const open = app.rosterPlayedOpen?.has(person.id) === true;
  let rows = '';
  if (open) {
    const range = periodRange(filters, todayISO());
    const detail = playedByOrganizerForRoster(person.id, {
      roster: app.roster,
      players: statsPlayerList(),
      matches: statsMatchList(),
      range,
      organizerOf: playedOrganizerName,
    });
    rows = detail.map((row) => `<li><span class="played-org"><span>${esc(row.name)}</span><b>${row.count} ${row.count === 1 ? 'partido' : 'partidos'}</b></span></li>`).join('');
  }
  return `<div class="owe-box played-box${open ? ' open' : ''}" id="roster-played-${esc(person.id)}">
    <button type="button" class="owe-toggle" data-roster-played-toggle="${esc(person.id)}" data-roster-played="${n}" aria-expanded="${open ? 'true' : 'false'}" aria-label="${open ? 'Ocultar con quién se anotó' : 'Ver con quién se anotó'}">
      <span>Partidos jugados: <b>${n}</b></span>
      <svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
    </button>
    <ul class="owe-list"${open ? '' : ' hidden'}>${rows}</ul>
  </div>`;
}

function rosterTransferBox(person) {
  const info = person?.transferLater;
  if (!info || !(info.total > 0)) return '';
  const open = app.rosterTransferOpen?.has(person.id) === true;
  const rows = info.rows.map((row) => {
    const when = [numericDate(row.date), shortHour(row.time)].filter(Boolean).join(' · ');
    return `<li><button type="button" class="owe-player" data-roster-transfer="${esc(person.id)}" data-transfer-player="${esc(row.playerId)}" data-transfer-match="${esc(row.matchId)}"><span>${esc(when || row.text)}</span><b>${esc(formatARS(row.owed))}</b></button></li>`;
  }).join('');
  return `<div class="owe-box${open ? ' open' : ''}" id="roster-transfer-${esc(person.id)}">
    <button type="button" class="owe-toggle" data-roster-transfer-toggle="${esc(person.id)}" aria-expanded="${open ? 'true' : 'false'}" aria-label="${open ? 'Ocultar lo que va a transferir' : 'Ver lo que va a transferir'}">
      <span>Transfiere después: <b>${esc(formatARS(info.total))}</b></span>
      <svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
    </button>
    <ul class="owe-list"${open ? '' : ' hidden'}>${rows}</ul>
  </div>`;
}

function rosterMatches() {
  const q = rosterQuery();
  const debtOn = app.rosterDebtors === true;
  const creditOn = app.rosterCreditors === true;
  const transferOn = app.rosterTransferLater === true;
  const filters = cleanRosterFilters(app.rosterFilters);
  const base = searchRoster(transferOn ? rosterTransferRows() : rosterForOrganizer(app.roster, actor()), q);
  const counts = sortsByPlayed(filters) ? rosterPlayedCounts(filters) : null;
  // v316: Con deuda, Con crédito, Suspendidos, Nivel y la búsqueda se combinan; el orden va al final.
  // v317: también Sin teléfono e Inactivos.
  const people = applyRosterFilters(base, {
    debt: debtOn,
    credit: creditOn,
    filters,
    ctx: {
      debt: (person) => rosterPersonDebt(person).total,
      credit: (person) => rosterPersonCredit(person),
      suspended: (person) => fichaSuspended(person) !== '',
      played: (person) => counts?.get(person.id) || 0,
      lastSignup: filters.inactive ? rosterLastSignups() : null,
      today: todayISO(),
    },
  });
  return { q, debtOn, creditOn, transferOn, filters, counts, base, people };
}

/** v316: partidos jugados por ficha en el período elegido. Se recalcula solo si cambian los datos o el período. */
let rosterPlayedMemo = null;
function rosterPlayedCounts(filters) {
  const today = todayISO();
  const range = periodRange(filters, today);
  const key = `${filters.period}|${range?.from || ''}|${range?.to || ''}|${today}`;
  const refs = [app.players, app.statsPlayers, app.matches, app.history, app.statsMatches, app.roster];
  if (rosterPlayedMemo && rosterPlayedMemo.key === key && refs.every((item, i) => rosterPlayedMemo.refs[i] === item)) return rosterPlayedMemo.counts;
  const counts = playedCountsByRoster({ roster: app.roster, players: statsPlayerList(), matches: statsMatchList(), range });
  rosterPlayedMemo = { key, refs, counts };
  return counts;
}

/** v317: última inscripción con este organizador por ficha. Se recalcula solo si cambian los datos. */
let rosterSignupMemo = null;
function rosterLastSignups() {
  const me = actor();
  const refs = [app.players, app.statsPlayers, app.matches, app.history, app.statsMatches, app.roster, me.uid, me.name];
  if (rosterSignupMemo && refs.every((item, i) => rosterSignupMemo.refs[i] === item)) return rosterSignupMemo.last;
  const last = lastSignupWithOrganizer({
    roster: app.roster,
    players: statsPlayerList(),
    matches: statsMatchList(),
    actor: { uid: me.uid, name: me.name },
  });
  rosterSignupMemo = { refs, last };
  return last;
}

/** v317: «Inactivos» necesita todo el historial de partidos. */
function rosterInactivePending(filters) {
  if (!cleanRosterFilters(filters).inactive || app.guestPlayer) return false;
  if (typeof app.store?.loadStatsRange !== 'function') return false;
  return !statsRangeReady(HISTORIC_FROM, todayISO());
}

/** v316: ¿falta cargar partidos para contar el período elegido? (en demo todo está en memoria) */
function rosterPlayedPending(filters) {
  if (!sortsByPlayed(filters)) return false;
  const range = playedLoadRange(filters, todayISO());
  if (!range || typeof app.store?.loadStatsRange !== 'function') return false;
  return !statsRangeReady(range.from, range.to);
}

/**
 * v316: «Más/Menos partidos jugados» pide el historial y el rango del período (Estadísticas usa lo mismo).
 * Si no alcanza a cargar, reintenta unos segundos; al terminar repinta la lista.
 */
let rosterPlayedPump = null;
function ensureRosterPlayedData() {
  const filters = cleanRosterFilters(app.rosterFilters);
  const inactive = !!filters.inactive;
  if ((!sortsByPlayed(filters) && !inactive) || app.guestPlayer) return;
  app.store?.ensureData?.('history');
  const load = app.store?.loadStatsRange;
  // v317: Inactivos mira todo el historial.
  const range = inactive ? { from: HISTORIC_FROM, to: todayISO() } : playedLoadRange(filters, todayISO());
  if (typeof load !== 'function' || !range || rosterPlayedPump) return;
  rosterPlayedPump = (async () => {
    for (let guard = 0; guard < 8; guard += 1) {
      if (statsRangeReady(range.from, range.to)) break;
      const ok = await Promise.resolve(load.call(app.store, range.from, range.to)).catch(() => false);
      if (ok || statsRangeReady(range.from, range.to)) continue;
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  })().finally(() => {
    rosterPlayedPump = null;
    if (route().name === 'roster') paintRosterBody();
  });
}

/**
 * v303: Jugadores muestra de a ROSTER_PAGE fichas, como Historial: al llegar al final se suman más solas
 * y el botón «Cargar más» queda por si no se cargan. Cambiar la búsqueda o el filtro vuelve al principio.
 */
const ROSTER_PAGE = 60;
/** v308: crédito > 0 de esta ficha solo con el organizador logueado (misma privacidad que el perfil). */
function rosterPersonCredit(person) {
  const me = staffActor();
  if (!person || !me.uid || app.creditsError) return 0;
  try {
    const row = creditPanelRows(app.credits, creditKeysOf(null, person), me).find((item) => item.organizerUid === me.uid);
    return row ? Number(row.amount) || 0 : 0;
  } catch (error) {
    console.error(error);
    return 0;
  }
}

function rosterShownCount(people, q, debtOn, creditOn = false, filters = null) {
  const f = cleanRosterFilters(filters);
  const key = `${String(q || '').trim()}|${debtOn ? 1 : 0}|${creditOn ? 1 : 0}|${f.suspended ? 1 : 0}|${f.noPhone ? 1 : 0}|${f.inactive}|${f.levelOp}${f.levelScore}|${f.sort}|${f.period}${f.from}${f.to}`;
  if (app.rosterShownKey !== key) {
    app.rosterShownKey = key;
    app.rosterShown = ROSTER_PAGE;
  }
  let count = Math.max(ROSTER_PAGE, Number(app.rosterShown) || ROSTER_PAGE);
  const id = app.rosterRevealId;
  if (id && Date.now() < (app.rosterRevealUntil || 0)) {
    const at = people.findIndex((person) => person.id === id);
    if (at >= count) count = at + 1;
  }
  return count;
}

function rosterBodyHtml() {
  const { q, debtOn, creditOn, transferOn, filters, counts, people } = rosterMatches();
  const extraOn = filters.suspended || filters.noPhone || !!filters.inactive || !!filters.levelOp;
  const empty = q
    ? 'Nadie coincide con esa búsqueda.'
    : (extraOn ? 'Nadie coincide con esos filtros.' : debtOn && creditOn ? 'Ningún jugador tiene deuda y crédito con vos a la vez.'
      : creditOn ? 'Ningún jugador tiene crédito con vos.'
        : (transferOn && !debtOn && !creditOn ? 'Nadie tiene «Transfiere después» pendiente en tus partidos.'
          : debtOn ? 'Nadie te debe de los partidos ya jugados.' : 'Todavía no hay jugadores guardados. Cuando anotás a alguien en un partido, se guarda acá. El WhatsApp es opcional.'));
  if (!people.length && app.rosterReady === false) return `<div class="loading" id="roster-list">Cargando…</div>`;
  if (!people.length) return `<p class="empty-wait" id="roster-list">${esc(empty)}</p>`;
  const count = rosterShownCount(people, q, debtOn, creditOn, filters);
  const more = people.length > count ? '<button type="button" class="btn block" id="roster-more">Cargar más</button>' : '';
  const loading = rosterPlayedPending(filters);
  const inactiveLoading = rosterInactivePending(filters);
  const inactiveNote = filters.inactive
    ? `<p class="hint roster-played-note" id="roster-inactive-note">${inactiveLoading ? 'Cargando partidos anteriores… la lista puede cambiar.' : `Sin anotarse con vos hace más de ${filters.inactive === '12' ? '1 año' : `${esc(filters.inactive)} meses`}. Los que nunca se anotaron con vos van al final.`}</p>`
    : '';
  const note = sortsByPlayed(filters)
    ? `<p class="hint roster-played-note" id="roster-played-note">${loading ? 'Cargando partidos jugados… el orden puede cambiar.' : `Partidos jugados ${esc(periodLabel(filters))}.`}</p>`
    : '';
  return `${inactiveNote}${note}<ul class="slots" id="roster-list">${rosterRowsHtml(people.slice(0, count), { filters, counts })}</ul>${more}`;
}

function showMoreRoster() {
  if (!$('#roster-more')) return;
  app.rosterShown = (Number(app.rosterShown) || ROSTER_PAGE) + ROSTER_PAGE;
  paintRosterBody();
}

function rosterNearEnd() {
  if (route().name !== 'roster' || !$('#roster-more')) return;
  const scroller = document.scrollingElement || document.documentElement;
  const remain = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
  if (remain < 800) showMoreRoster();
}

let rosterRevealJustScrolled = false;

function revealRosterPlayer() {
  const id = app.rosterRevealId;
  if (!id || app.rosterRevealScrolled || Date.now() >= (app.rosterRevealUntil || 0)) return;
  const row = document.querySelector(`#roster-list [data-roster="${CSS.escape(id)}"]`);
  if (!row) return;
  app.rosterRevealScrolled = true;
  rosterRevealJustScrolled = true;
  const delta = revealScrollDelta(row);
  const scroller = document.scrollingElement || document.documentElement;
  if (Math.abs(delta) > 1) scroller.scrollTop += delta;
}

/** Muestra el alta antes del snapshot y deja la lista sin búsqueda ni filtro de deuda. */
function stageNewRoster(id, fields) {
  const me = actor();
  const person = {
    id,
    name: String(fields?.name || '').trim(),
    phone: fields?.phone || '',
    createdBy: me.name || '',
    createdByUid: me.uid || '',
    hasPhone: !!fields?.phone,
    ...(me.uid ? { holders: [me.uid] } : {}),
    ...(cleanShortName(fields?.shortName) ? { shortName: cleanShortName(fields.shortName) } : {}),
  };
  const until = Date.now() + 15000;
  // Si el snapshot ya trajo la ficha, no hay que retenerla: un borrado posterior
  // volvería a mostrarla. Si todavía no está, se sostiene hasta que llegue.
  if (app.roster.some((row) => row.id === id)) app.rosterPending = null;
  else {
    app.rosterPending = { id, person, until };
    app.roster = app.roster.concat(person);
  }
  const live = $('#roster-q');
  app.rosterClearedText = live ? String(live.value || '') : '';
  if (live) live.value = '';
  app.rosterQuery = '';
  app.rosterQueryPinned = true;
  app.rosterDebtors = false;
  app.rosterCreditors = false;
  // v316: el alta nueva tiene que verse: se sueltan Suspendidos y Nivel (el orden se queda).
  app.rosterFilters = { ...cleanRosterFilters(app.rosterFilters), suspended: false, levelOp: '', noPhone: false, inactive: '' };
  app.rosterRevealId = id;
  app.rosterRevealUntil = until;
  app.rosterRevealScrolled = false;
}

function bindRosterList() {
  const moreBtn = $('#roster-more');
  if (moreBtn) moreBtn.onclick = () => showMoreRoster();
  if (!app.rosterScrollBound) {
    app.rosterScrollBound = true;
    window.addEventListener('scroll', () => rosterNearEnd(), { passive: true });
  }
  requestAnimationFrame(() => rosterNearEnd());
  const list = $('#roster-list');
  if (list) list.onclick = (e) => {
    // v324: «Transfiere después», igual que «Me debe».
    // v330: detalle de partidos jugados por organizador.
    const playedToggle = e.target.closest('[data-roster-played-toggle]');
    if (playedToggle) {
      e.preventDefault();
      const id = playedToggle.dataset.rosterPlayedToggle;
      if (!app.rosterPlayedOpen) app.rosterPlayedOpen = new Set();
      if (app.rosterPlayedOpen.has(id)) app.rosterPlayedOpen.delete(id);
      else app.rosterPlayedOpen.add(id);
      paintRosterBody();
      return;
    }
    const transferToggle = e.target.closest('[data-roster-transfer-toggle]');
    if (transferToggle) {
      e.preventDefault();
      const id = transferToggle.dataset.rosterTransferToggle;
      if (!app.rosterTransferOpen) app.rosterTransferOpen = new Set();
      if (app.rosterTransferOpen.has(id)) app.rosterTransferOpen.delete(id);
      else app.rosterTransferOpen.add(id);
      paintRosterBody();
      return;
    }
    const transferJump = e.target.closest('[data-roster-transfer]');
    if (transferJump) {
      e.preventDefault();
      const rosterId = transferJump.dataset.rosterTransfer;
      if (!app.rosterTransferOpen) app.rosterTransferOpen = new Set();
      if (rosterId) app.rosterTransferOpen.add(rosterId);
      const pool = mergeById(app.players || [], app.statsPlayers);
      const match = mergeById(knownMatches(), app.statsMatches).find((item) => item.id === transferJump.dataset.transferMatch);
      const who = pool.find((item) => item.id === transferJump.dataset.transferPlayer);
      if (match && who && canAdd(match, actor().uid)) {
        const hash = location.hash;
        openPaymentForm(match, who, {
          returnTo: () => {
            if (rosterId) app.rosterTransferOpen.add(rosterId);
            if (location.hash !== hash) location.hash = hash;
            if (sheet.open) closeSheet();
          },
        });
      }
      return;
    }
    const toggle = e.target.closest('[data-roster-debt-toggle]');
    if (toggle) {
      e.preventDefault();
      const id = toggle.dataset.rosterDebtToggle;
      if (!app.rosterDebtOpen) app.rosterDebtOpen = new Set();
      if (app.rosterDebtOpen.has(id)) app.rosterDebtOpen.delete(id);
      else app.rosterDebtOpen.add(id);
      paintRosterBody();
      return;
    }
    const jump = e.target.closest('[data-roster-debt]');
    if (jump) {
      e.preventDefault();
      const rosterId = jump.dataset.rosterDebt;
      if (!app.rosterDebtOpen) app.rosterDebtOpen = new Set();
      if (rosterId) app.rosterDebtOpen.add(rosterId);
      const match = knownMatches().find((item) => item.id === jump.dataset.debtMatch);
      const who = app.players.find((item) => item.id === jump.dataset.debtPlayer);
      if (match && who && canAdd(match, actor().uid)) {
        const hash = location.hash;
        openPaymentForm(match, who, {
          returnTo: () => {
            if (rosterId) app.rosterDebtOpen.add(rosterId);
            if (location.hash !== hash) location.hash = hash;
            if (sheet.open) closeSheet();
          },
        });
      }
      return;
    }
    const edit = e.target.closest('[data-roster-edit]');
    if (edit) {
      const person = app.roster.find((r) => r.id === edit.dataset.rosterEdit);
      if (!person || !canEditRosterNick(person, actorWithRole())) return;
      return openRosterForm(person);
    }
    const del = e.target.closest('[data-roster-del]');
    if (del) return deleteRosterPlayer(app.roster.find((r) => r.id === del.dataset.rosterDel));
    const open = e.target.closest('[data-roster-open]');
    if (open) {
      const id = open.dataset.rosterOpen;
      // v324: fila provisoria de «Transfiere después» (sin ficha): se abre como desde el partido.
      if (String(id).startsWith('xfer:')) {
        const row = rosterTransferRows().find((item) => item.id === id);
        const player = row ? mergeById(app.players || [], app.statsPlayers).find((item) => item.id === row.transferLater?.playerId) : null;
        if (player) void openPlayerProfile(player, row.transferLater?.matchId || player.matchId);
        return;
      }
      app.profileMatchId = null;
      app.profileViaMatchId = null;
      // v324: ficha que este organizador no tiene agendada: se ve el detalle igual que entrando desde el partido.
      const person = (app.roster || []).find((item) => item.id === id);
      if (app.rosterTransferLater === true && person && !rosterHeldBy(person, actor())) app.profileViaMatchId = id;
      location.hash = `#/jugador/${encodeURIComponent(id)}`;
    }
  };
}

function paintRosterBody() {
  const box = $('#roster-body');
  if (!box) return false;
  releasePinnedRosterQuery($('#roster-q'));
  const { q, base } = rosterMatches();
  app.rosterQuery = q;
  box.innerHTML = rosterBodyHtml();
  const add = $('#roster-add-new');
  if (add) add.hidden = !(q.trim() && base.length === 0);
  bindRosterList();
  revealRosterPlayer();
  paintRosterTitle();
  return true;
}

/** v317: «Jugadores (N)» con todos los que matchean la búsqueda y los filtros (no solo los dibujados). */
function rosterTitleText() {
  if (app.rosterReady === false && !(app.roster || []).length) return 'Jugadores';
  return `Jugadores (${rosterMatches().people.length})`;
}
function paintRosterTitle() {
  const title = $('#roster-title');
  if (title) title.textContent = rosterTitleText();
}

function renderRoster() {
  releasePinnedRosterQuery($('#roster-q'));
  const { q, debtOn, creditOn, filters, base } = rosterMatches();
  app.rosterQuery = q;
  ensureRosterPlayedData();
  const showAdd = !!q.trim() && base.length === 0;
  const html = `
    <h2 class="section" id="roster-title">${esc(rosterTitleText())}</h2>
    ${app.rosterError ? `<div class="banner error roster-error" id="roster-error">${esc(app.rosterError)}</div>` : ''}
    <div class="roster-stick" id="roster-stick">
    <label class="field roster-search"><span>Buscar</span><div class="find-row"><input id="roster-q" autocomplete="off" placeholder="Nombre o teléfono" value="${esc(q)}"><button type="button" class="btn find-add" id="roster-add-new"${showAdd ? '' : ' hidden'} aria-label="Agregar jugador">+</button></div></label>
    ${rosterFilterBarHtml({ debtOn, creditOn, filters })}
    </div>
    <div id="roster-body">${rosterBodyHtml()}</div>
    <div class="actionbar"><div class="actionbar-inner">
      <button class="btn primary" id="btn-add-roster">${ICON.plus}Agregar jugador</button>
    </div></div>`;
  if (!replaceView(html)) {
    paintRosterFilterBar();
    paintRosterBody();
    revealRosterPlayer();
    return;
  }
  const input = $('#roster-q');
  bindComposedSearch(input, () => { paintRosterBody(); });
  $('#btn-add-roster').onclick = () => openRosterForm();
  const addNew = $('#roster-add-new');
  if (addNew) addNew.onclick = () => {
    const text = input.value.trim();
    if (!text) return;
    openRosterForm(null, { name: text });
  };
  const filterBar = $('#roster-filters');
  if (filterBar) filterBar.onclick = (e) => {
    const chip = e.target.closest('button');
    if (!chip) return;
    if (chip.id === 'roster-filters-open') { openRosterFiltersSheet(); return; }
    if (chip.id === 'roster-dups') { location.hash = '#/jugadores/duplicados'; return; }
    if (chip.id === 'roster-debtors') {
      app.rosterDebtors = !app.rosterDebtors;
      if (app.rosterDebtors) app.store?.ensureData?.('history');
    } else if (chip.id === 'roster-transfer-later') {
      // v324
      app.rosterTransferLater = !app.rosterTransferLater;
      if (app.rosterTransferLater) app.store?.ensureData?.('history');
    } else if (chip.id === 'roster-creditors') {
      app.rosterCreditors = !app.rosterCreditors;
    } else if (chip.id === 'roster-suspended') {
      app.rosterFilters = { ...cleanRosterFilters(app.rosterFilters), suspended: !cleanRosterFilters(app.rosterFilters).suspended };
    } else if (chip.id === 'roster-no-phone') {
      // v317
      app.rosterFilters = { ...cleanRosterFilters(app.rosterFilters), noPhone: !cleanRosterFilters(app.rosterFilters).noPhone };
    } else return;
    paintRosterFilterBar();
    paintRosterBody();
  };
  bindRosterList();
  revealRosterPlayer();
}

/* ───────── v316: barra de filtros y ventana «Filtros» de Jugadores ───────── */
function rosterFilterBarHtml({ debtOn, creditOn, filters, transferOn = app.rosterTransferLater === true }) {
  const n = activeFilterCount({ debt: debtOn, credit: creditOn, filters }) + (transferOn ? 1 : 0);
  const chip = (id, label, on) => `<button type="button" class="btn chip${on ? ' on' : ''}" id="${id}" aria-pressed="${on ? 'true' : 'false'}">${label}</button>`;
  return `<div class="roster-filterbar" id="roster-filters" role="toolbar" aria-label="Filtros de Jugadores">
      <button type="button" class="btn chip filters-btn${n ? ' on' : ''}" id="roster-filters-open" aria-haspopup="dialog">${ICON.sliders}<span id="roster-filters-label">Filtros${n ? ` (${n})` : ''}</span></button>
      ${chip('roster-debtors', 'Con deuda', debtOn)}${chip('roster-transfer-later', 'Transfiere después', transferOn)}${chip('roster-creditors', 'Con crédito', creditOn)}${chip('roster-suspended', 'Suspendidos', filters.suspended)}
      <button type="button" class="btn chip" id="roster-dups">Duplicados</button>
      ${chip('roster-no-phone', 'Sin teléfono', filters.noPhone)}
    </div>`;
}

/** Actualiza la barra sin volver a dibujarla (así no pierde el desplazamiento). */
function paintRosterFilterBar() {
  const filters = cleanRosterFilters(app.rosterFilters);
  const debtOn = app.rosterDebtors === true;
  const creditOn = app.rosterCreditors === true;
  const mark = (id, on) => {
    const el = $(id);
    if (!el) return;
    el.classList.toggle('on', on);
    el.setAttribute('aria-pressed', on ? 'true' : 'false');
  };
  mark('#roster-debtors', debtOn);
  mark('#roster-transfer-later', app.rosterTransferLater === true);
  mark('#roster-creditors', creditOn);
  mark('#roster-suspended', filters.suspended);
  mark('#roster-no-phone', filters.noPhone);
  const n = activeFilterCount({ debt: debtOn, credit: creditOn, filters }) + (app.rosterTransferLater === true ? 1 : 0);
  const label = $('#roster-filters-label');
  if (label) label.textContent = `Filtros${n ? ` (${n})` : ''}`;
  const open = $('#roster-filters-open');
  if (open) open.classList.toggle('on', n > 0);
}

function rosterFiltersSheetHtml() {
  const f = cleanRosterFilters(app.rosterFilters);
  const opt = (list, current) => list.map((item) => `<option value="${esc(item.value)}"${item.value === current ? ' selected' : ''}>${esc(item.label)}</option>`).join('');
  const scores = LEVEL_SCORES.map((n) => `<option value="${n}"${n === f.levelScore ? ' selected' : ''}>${n}</option>`).join('');
  const check = (name, label, on) => `<label class="checkline"><input type="checkbox" name="${name}"${on ? ' checked' : ''}><span>${label}</span></label>`;
  return `<form id="roster-filters-form" novalidate>
      <h3>Filtros</h3>
      <div class="rf-checks">${check('debt', 'Con deuda', app.rosterDebtors === true)}${check('transferLater', 'Transfiere después', app.rosterTransferLater === true)}${check('credit', 'Con crédito', app.rosterCreditors === true)}${check('suspended', 'Suspendidos', f.suspended)}${check('noPhone', 'Sin teléfono', f.noPhone)}</div>
      <div class="field"><span>Nivel de juego</span>
        <div class="row rf-level">
          <select name="levelOp" id="rf-level-op" aria-label="Condición del nivel">${opt(LEVEL_OPS, f.levelOp)}</select>
          <select name="levelScore" id="rf-level-score" aria-label="Puntaje del nivel"${f.levelOp ? '' : ' hidden'}>${scores}</select>
        </div>
      </div>
      <label class="field"><span>Inactivos</span><select name="inactive" id="rf-inactive">${opt(INACTIVE_OPTIONS, f.inactive)}</select></label>
      <label class="field"><span>Ordenar por</span><select name="sort" id="rf-sort">${opt(SORTS, f.sort)}</select></label>
      <div class="field" id="rf-period-box"${sortsByPlayed(f) ? '' : ' hidden'}>
        <span>Partidos jugados</span>
        <select name="period" id="rf-period" aria-label="Período">${opt(PERIODS, f.period)}</select>
        <div class="row" id="rf-range"${f.period === 'range' ? '' : ' hidden'}>
          <label class="field"><span>Desde</span><input type="date" name="from" id="rf-from" value="${esc(f.from)}"></label>
          <label class="field"><span>Hasta</span><input type="date" name="to" id="rf-to" value="${esc(f.to)}"></label>
        </div>
      </div>
      <div class="field"><div class="err" id="rf-filters-err"></div></div>
      <div class="sheet-actions"><button type="button" class="btn" id="rf-clear">Limpiar filtros</button><button class="btn primary" type="submit" id="rf-apply">Aplicar</button></div>
    </form>`;
}

function openRosterFiltersSheet() {
  openSheet(rosterFiltersSheetHtml());
  const form = $('#roster-filters-form');
  if (!form) return;
  const sync = () => {
    $('#rf-level-score').hidden = !form.levelOp.value;
    $('#rf-period-box').hidden = !(form.sort.value === 'most' || form.sort.value === 'least');
    $('#rf-range').hidden = form.period.value !== 'range';
  };
  form.levelOp.onchange = sync;
  form.sort.onchange = sync;
  form.period.onchange = sync;
  $('#rf-clear').onclick = () => {
    app.rosterDebtors = false;
    app.rosterCreditors = false;
    app.rosterTransferLater = false;
    app.rosterFilters = defaultRosterFilters();
    closeSheet();
    paintRosterFilterBar();
    paintRosterBody();
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    const next = cleanRosterFilters({
      suspended: form.suspended.checked,
      noPhone: form.noPhone.checked,
      inactive: form.inactive.value,
      levelOp: form.levelOp.value,
      levelScore: form.levelScore.value,
      sort: form.sort.value,
      period: form.period.value,
      from: form.from.value,
      to: form.to.value,
    });
    if (sortsByPlayed(next) && next.period === 'range' && !next.from && !next.to) {
      $('#rf-filters-err').textContent = 'Poné al menos una fecha (Desde o Hasta).';
      return;
    }
    app.rosterDebtors = form.debt.checked;
    app.rosterCreditors = form.credit.checked;
    app.rosterTransferLater = form.transferLater?.checked === true;
    if (app.rosterTransferLater) app.store?.ensureData?.('history');
    app.rosterFilters = next;
    if (app.rosterDebtors) app.store?.ensureData?.('history');
    closeSheet();
    ensureRosterPlayedData();
    paintRosterFilterBar();
    paintRosterBody();
  };
}

function rosterFormError(error, formId) {
  const el = document.getElementById(formId);
  if (error?.code === 'already-in-match') {
    if (el) el.textContent = error.message || ALREADY_IN_MATCH;
    return;
  }
  if (isRosterDenied(error)) {
    const msg = ROSTER_DENIED_WRITE;
    if (el) el.textContent = msg;
    showError(msg);
    return;
  }
  if (error?.code === 'roster-duplicate') {
    if (el) {
      el.textContent = '';
      el.append(document.createTextNode(`${error.message} `));
      if (error.rosterId) {
        const open = document.createElement('button');
        open.type = 'button';
        open.className = 'btn';
        open.id = 'roster-dup-open';
        open.textContent = 'Abrir';
        open.onclick = () => {
          closeSheet();
          location.hash = `#/jugador/${encodeURIComponent(error.rosterId)}`;
        };
        el.append(open);
      }
    }
    return;
  }
  toast(saveErrorText(error, 'No se pudo guardar: ' + (error?.code || error?.message || error)));
}

function openRosterForm(person, opts = {}) {
  const presetName = !person ? String(opts.name || '').trim() : '';
  const lockPhone = phoneHidden(person);
  const locked = person && !canEditRoster(person, actor());
  openSheet(`
    <form id="roster-form" novalidate>
      <h3>${person ? 'Editar jugador' : 'Agregar a Jugadores'}</h3>
      ${locked ? `<p class="hint edit-lock" id="edit-lock">${esc(EDIT_LOCK_TEXT)}</p>` : ''}
      <p class="hint">Nombre completo. El WhatsApp es opcional. Si otro organizador ya tiene ese número, es el mismo jugador. Si lo tenés vos, no se duplica.</p>
      <label class="field"><span>Nombre</span><input name="name" required autofocus autocomplete="off" autocapitalize="words" data-cap-words="1" maxlength="60" placeholder="Ej: Ernesto Pereira" value="${esc(person?.name || presetName)}"></label>
      <label class="field"><span>Nombre corto (o apodo)</span><input name="shortName" maxlength="40" autocomplete="off" autocapitalize="words" data-cap-words="1" placeholder="Ej: Tito" value="${esc(person?.shortName || '')}">${locked ? nickHintHtml(person, actorWithRole()) : ''}</label>
      ${lockPhone ? `<p class="hint private-wa">${esc(PRIVATE_WA_TEXT)}</p>` : `<label class="field"><span>WhatsApp</span>${person ? `<input name="phone" type="tel" inputmode="tel" autocomplete="off" placeholder="Ej: 11 1234-5678" value="${esc(displayFromWa(person.phone))}">` : `<div class="phone-row"><input name="phone" type="tel" inputmode="tel" autocomplete="off" placeholder="Ej: 11 1234-5678" value="">${waShareControl('wa-share', { named: true })}</div>`}
        <div class="small muted" id="rf-phone">Característica + número. Sin 0 ni 15 también sirve.</div></label>`}
      <div class="field"><div class="err" id="rf-err"></div></div>
      <div class="sheet-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary" type="submit"${locked ? ' disabled' : ''}>${person ? 'Guardar' : 'Agregar'}</button></div>
    </form>`);
  const form = $('#roster-form');
  if (presetName && form?.name) {
    const placeCaret = () => {
      const input = form.name;
      if (!input?.isConnected) return;
      const len = input.value.length;
      input.focus();
      try { input.setSelectionRange(len, len); } catch { /* el navegador puede rechazar el rango */ }
    };
    setTimeout(placeCaret, 80);
  }
  if (locked) {
    // Un organizador puede guardar su apodo propio aunque la ficha sea de otro.
    const nickOk = canEditRosterNick(person, actorWithRole());
    form.querySelectorAll('input, textarea, select').forEach((el) => { el.disabled = !(nickOk && el.name === 'shortName'); });
    const save = form.querySelector('button[type=submit]');
    if (save && nickOk) save.disabled = false;
    form.onsubmit = (e) => {
      e.preventDefault();
      if (!nickOk) return;
      const nick = cleanShortName(form.shortName.value);
      if (nick === cleanShortName(person.shortName)) { closeSheet(); return; }
      Promise.resolve(app.store.setRosterNick(person.id, nick)).then(() => { closeSheet(); toast('Apodo actualizado'); }).catch((err) => {
        if (isRosterDenied(err)) {
          const el = document.getElementById('rf-err');
          if (el) el.textContent = ROSTER_NICK_DENIED;
          showError(ROSTER_NICK_DENIED);
          return;
        }
        rosterFormError(err, 'rf-err');
      });
    };
    return;
  }
  const hint = $('#rf-phone');
  if (form.phone) form.phone.addEventListener('input', () => {
    const v = form.phone.value.trim();
    if (!v) { hint.className = 'small muted'; hint.textContent = 'Característica + número. Sin 0 ni 15 también sirve.'; return; }
    const r = normalizePhone(v);
    hint.className = r.ok ? 'ok' : 'err';
    hint.textContent = r.ok ? `✓ ${r.display}` : r.error;
  });
  form.onsubmit = (e) => {
    e.preventDefault();
    const name = form.name.value.trim();
    const shortName = form.shortName.value;
    const phoneRaw = form.phone ? form.phone.value.trim() : null;
    if (!name) { $('#rf-err').textContent = 'Poné el nombre.'; return; }
    let phone = '';
    if (phoneRaw) {
      const r = normalizePhone(phoneRaw);
      if (!r.ok) { $('#rf-err').textContent = r.error; return; }
      phone = r.wa;
    }
    if (person) app.mergingRosterId = person.id;
    const job = person
      ? app.store.updateRoster(person.id, phoneRaw === null ? { name, shortName } : { name, phone, shortName })
      : app.store.addRoster({ name, phone, shortName, phoneShared: $('#wa-share')?.checked === true }, app.who);
    Promise.resolve(job).then((id) => {
      if (!person && id) stageNewRoster(id, { name, phone, shortName });
      if (person && id && id !== person.id && location.hash.includes(encodeURIComponent(person.id))) {
        if (app.profileViaMatchId === person.id) app.profileViaMatchId = id;
        location.hash = `#/jugador/${encodeURIComponent(id)}`;
      }
      closeSheet();
      toast(person ? 'Jugador actualizado' : 'Guardado en Jugadores');
    }).catch((err) => rosterFormError(err, 'rf-err')).finally(() => {
      if (person && app.mergingRosterId === person.id) app.mergingRosterId = '';
    });
  };
}

async function deleteRosterPlayer(person) {
  if (!person) return;
  const reasons = rosterDeleteReasons({
    person,
    players: app.players,
    matches: knownMatches(),
    credits: app.credits,
    prices: livePrices(),
    organizer: staffActor(),
    compensatedDates: compensatedDateSet(),
  });
  if (reasons.length) {
    await askNotice(`No se puede borrar a ${person.name}.\n${reasons.join('\n')}`);
    return;
  }
  if (!(await askConfirm(`¿Borrar a ${person.name} de Jugadores? No lo quita de los partidos.`, { danger: true }))) return;
  if (app.rosterPending?.id === person.id) app.rosterPending = null;
  Promise.resolve(app.store.deleteRoster(person.id)).then(() => toast(`${person.name} borrado`)).catch((err) => {
    if (err?.code === 'roster-delete-blocked') askNotice(`No se puede borrar a ${person.name}.\n${(err.reasons || []).join('\n')}`);
    else if (isRosterDenied(err)) showError(ROSTER_DENIED_WRITE);
    else toast(saveErrorText(err, 'No se pudo borrar: ' + (err?.code || err?.message || err)));
  });
}

const noteId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
app.profileMatchId = null;
app.wantPhoneForm = false;

async function ensureRoster({ name, phone, rosterId, phoneKey: key, phoneShared, strictName = false }) {
  const cleanName = String(name || '').trim();
  const sameName = (person) => foldText(person?.name) === foldText(cleanName);
  if (rosterId && app.roster.some((person) => person.id === rosterId)) return rosterId;
  const wa = canonicalPhone(phone);
  const ident = key || (wa ? phoneIdentity({ phone: wa }) : '');
  if (wa) {
    const found = app.roster.find((person) => rosterByPhone([person], wa));
    if (found && (!strictName || sameName(found))) return found.id;
    if (found && strictName) return app.store.addRoster({ name: cleanName }, app.who);
  }
  if (ident) {
    const found = app.roster.find((person) => phoneIdentity(person) === ident && (!strictName || sameName(person)));
    if (found) return found.id;
    if (!wa) return rosterId || '';
  } else if (cleanName && !isAutoGuestName(cleanName)) {
    const found = app.roster.find((person) => !phoneIdentity(person) && foldText(person.name) === foldText(cleanName));
    if (found) return found.id;
  }
  if (!cleanName) return '';
  return app.store.addRoster({ name: cleanName, phone: wa, phoneShared: phoneShared === true }, app.who);
}

async function openPlayerProfile(player, matchId) {
  if (!player) return;
  app.profileMatchId = matchId || null;
  try {
    let id = player.rosterId && app.roster.some((person) => person.id === player.rosterId) ? player.rosterId : '';
    if (!id) id = await ensureRoster({ name: player.name, phone: player.phone, rosterId: player.rosterId, phoneKey: player.phoneKey });
    if (!id) { toast('No se pudo abrir el perfil'); return; }
    if (player.id && player.rosterId !== id) await app.store.updatePlayer(player.id, { rosterId: id });
    app.profileViaMatchId = id;
    location.hash = `#/jugador/${encodeURIComponent(id)}`;
  } catch (error) {
    if (error?.code === 'roster-duplicate') {
      const person = rosterByPhone(app.roster, player.phone) || rosterByIdentity(app.roster, player.phoneKey);
      if (person) {
        app.profileViaMatchId = person.id;
        location.hash = `#/jugador/${encodeURIComponent(person.id)}`;
        return;
      }
    }
    if (isRosterDenied(error)) { showError(`${ROSTER_DENIED_WRITE} El perfil no se pudo abrir.`); return; }
    toast('No se pudo abrir el perfil');
  }
}

function saveProfile(id, patch, done) {
  Promise.resolve(app.store.patchRoster(id, patch)).then(() => { if (done) done(); }).catch((error) => {
    if (error?.code === 'already-in-match') toast(error.message || ALREADY_IN_MATCH);
    else if (isRosterDenied(error)) showError(`${ROSTER_DENIED_WRITE} El perfil no se guardó.`);
    else toast(saveErrorText(error, 'No se pudo guardar: ' + (error?.code || error?.message || error)));
  });
}

/**
 * v245 (pedido 4): «Pagó $X en N partidos» de la ficha con todos los
 * organizadores, más lo que debe o va a pagar. Con lo ya cargado: sin lecturas.
 * Si hay plata con más de un organizador, una línea por cada uno debajo.
 */
function profilePayLine(person) {
  let money = null;
  try {
    money = playerMoneyAll({
      person,
      players: statsPlayerList(),
      roster: app.roster,
      matches: statsMatchList(),
      prices: livePrices(),
      staff: staffUsers(app.users).map((user) => ({ uid: user.uid || user.id || '', name: user.name || '' })),
      ...rosterGate(),
    });
  } catch (error) { console.error(error); }
  if (!money) return '';
  const split = money.rows.length > 1
    ? `<ul class="ledger-list" id="stat-pay-by">${money.rows.map((row) => `<li data-org="${esc(row.uid || row.name)}">${orgTextHtml(row.text, [{ name: row.name, uid: row.uid }])}</li>`).join('')}</ul>`
    : '';
  return `<p class="hint" id="stat-pay">${esc(money.text)}</p>${split}`;
}

function monthPlayedSection(person) {
  ensureCurrentStatsMonth();
  const today = todayISO();
  const waiting = typeof app.store?.loadStatsRange === 'function' && !statsMonthReady(today.slice(0, 7));
  if (waiting) {
    return `<section class="profile-block" id="month-played">
      <h2>Este mes</h2>
      <p class="hint" id="month-played-wait">Cargando el mes…</p>
    </section>`;
  }
  const who = rosterIdentity(person);
  const stats = monthPlayedStats({
    ...who,
    players: statsPlayerList(),
    matches: statsMatchList(),
    prices: livePrices(),
    venues: app.venues,
    staff: staffUsers(app.users).map((user) => ({ uid: user.uid || user.id || '', name: user.name || '' })),
    roster: app.roster,
  });
  const list = stats.rows.length
    ? `<ul class="played-list" id="month-played-list">${stats.rows.map((row) => `<li class="played-item">
        <div class="played-main">
          <div class="played-when">${esc(row.when)}</div>
          <div class="played-meta">${esc(row.meta)}</div>
          ${row.promo ? `<div class="promo-badge${row.specialPromo ? ' special-badge' : ''} played-promo">${esc(row.promo)}</div>` : ''}
        </div>
        <span class="org org-${esc(row.tone)}">${esc(row.label)}</span>
      </li>`).join('')}</ul>`
    : '';
  const totals = stats.rows.length
    ? `<div class="totals-card" id="month-played-totals">
        <ul>${stats.totals.map((row) => `<li><span>Con ${esc(row.name)}: ${row.count === 1 ? '1 partido' : `${row.count} partidos`}</span><span class="amt">${esc(row.amountText)}</span></li>`).join('')}
          <li class="grand"><span>Total general: ${stats.count === 1 ? '1 partido' : `${stats.count} partidos`}</span><span class="amt">${esc(formatARS(stats.totalAmount))}</span></li>
        </ul>
      </div>`
    : '';
  return `<section class="profile-block" id="month-played">
    <h2 id="month-played-title">${esc(stats.title)}</h2>
    ${list}
    ${totals}
  </section>`;
}

function profileMoney(person) {
  const panel = playerPanelPieces(null, person, PROFILE_PANEL, '', { moneyCards: true });
  return { panel, html: `
    <section class="profile-block" id="debt">
      ${panel.balance}
      ${panel.err}
    </section>
    ${panel.notesHtml}
    ${panel.statsButton}` };
}

const STATS_MODES = [
  { id: 'jugador', label: 'Jugador', title: 'Movimientos por jugador' },
  { id: 'dia', label: 'Día', title: 'Movimientos por día' },
  { id: 'mes', label: 'Mes', title: 'Movimientos por mes' },
  { id: 'anio', label: 'Año', title: 'Movimientos por año' },
];

function statsHash(mode, id) {
  const base = `#/estadisticas/${mode}`;
  return id ? `${base}/${encodeURIComponent(id)}` : base;
}

function moneyList(rows, empty) {
  if (!rows?.length) return `<p class="hint">${esc(empty)}</p>`;
  return `<ul class="ledger-list">${rows.map((row) => `<li>${esc(row.label || row.name)}: ${esc(formatARS(row.amount))}</li>`).join('')}</ul>`;
}

function renderStats(r) {
  const mode = STATS_MODES.some((item) => item.id === r.mode) ? r.mode : 'jugador';
  const prev = $('#stats-q');
  const searchFocused = !!(prev && document.activeElement === prev);
  const selStart = searchFocused ? prev.selectionStart : 0;
  const selEnd = searchFocused ? prev.selectionEnd : 0;
  const current = STATS_MODES.find((item) => item.id === mode) || STATS_MODES[0];
  const seg = `<div class="seg stats-seg" id="stats-mode">${STATS_MODES.map((item) => `<a class="btn ${item.id === mode ? 'primary' : ''}" href="${statsHash(item.id)}"${item.id === mode ? ' aria-current="page"' : ''}>${item.label}</a>`).join('')}</div>`;
  requestStatsRanges(mode, r.id);
  let body = statsLoadNote();
  if (mode === 'jugador') body += statsPlayerBody(r.id);
  else if (mode === 'dia') body += statsDayBody(r.id);
  else body += statsPeriodBody(mode === 'anio' ? 'year' : 'month', r.id);
  if (!replaceView(`<div id="stats-view"><h2 class="section" id="stats-title">${esc(current.title)}</h2>${seg}${body}</div>`)) return;
  bindStatsMore();
  bindStatsMonthPick();
  bindStatsMonthDetails();
  if (r.id) {
    if (mode === 'dia') bindStatsExpenses('day', r.id);
    else if (mode === 'mes') bindStatsExpenses('month', r.id);
    else if (mode === 'anio') bindStatsExpenses('year', r.id);
  }
  const input = $('#stats-q');
  if (input) {
    bindComposedSearch(input, () => {
      app.statsBrowse = true;
      app.statsQuery = input.value;
      render();
    });
    input.addEventListener('focus', () => {
      if (app.statsBrowse) return;
      app.statsBrowse = true;
      render();
    });
    if (searchFocused && !input.dataset.skipFocus) {
      input.focus({ preventScroll: true });
      const start = Number.isInteger(selStart) ? selStart : input.value.length;
      const end = Number.isInteger(selEnd) ? selEnd : input.value.length;
      try { input.setSelectionRange(start, end); } catch { /* el navegador puede rechazar el rango */ }
    }
  }
  const list = $('#stats-players');
  if (list) list.addEventListener('click', (event) => {
    const link = event.target.closest('a[href]');
    if (!link) return;
    app.statsBrowse = false;
    if (link.getAttribute('href') === location.hash) render();
  });
}

// v240: Estadísticas suma lo cargado más lo que pidió para el mes (o el año).
function statsMatchList() {
  return mergeById(knownMatches(), app.statsMatches);
}
function statsPlayerList() {
  return mergeById(app.players || [], app.statsPlayers);
}
// v245 (pedido 19): los rangos se piden de a uno, en orden (el mes en curso
// primero). Antes, si uno estaba en curso, los otros se descartaban hasta el
// próximo render. v283: en Año el pedido es un solo rango (1/1–ayer), no un mes detrás del otro.
let statsPump = null;
function kickStatsPump() {
  const load = app.store?.loadStatsRange;
  if (typeof load !== 'function' || statsPump) return;
  statsPump = (async () => {
    for (let guard = 0; guard < 40; guard += 1) {
      const next = (app.statsWanted || []).find((range) => !statsRangeReady(range.from, range.to));
      if (!next) break;
      const ok = await Promise.resolve(load.call(app.store, next.from, next.to)).catch(() => false);
      if (!ok && !statsRangeReady(next.from, next.to)) break;
    }
  })().finally(() => { statsPump = null; });
}
function requestStatsRanges(mode, id) {
  const load = app.store?.loadStatsRange;
  if (typeof load !== 'function') return;
  app.statsWanted = statsRangesFor({ mode, id, today: todayISO(), monthsBack: app.statsMonthsBack || 0, pickedMonths: app.statsPickedMonths || [] });
  kickStatsPump();
}
/** v279: la ficha del mes actual reusa loadStatsRange; si el historial (30) no cubre el mes, pide lo que falta. */
function ensureCurrentStatsMonth() {
  const load = app.store?.loadStatsRange;
  if (typeof load !== 'function') return;
  const range = monthRange(todayISO().slice(0, 7), todayISO());
  if (!range) return;
  const wanted = app.statsWanted || [];
  if (!wanted.some((row) => row.from === range.from && row.to === range.to)) {
    app.statsWanted = [range, ...wanted];
  }
  kickStatsPump();
}
function statsRangeReady(from, to) {
  const ready = app.store?.statsRangeReady;
  return typeof ready === 'function' ? ready.call(app.store, from, to) === true : true;
}
function statsMonthReady(ym) {
  return monthIsReady(ym, todayISO(), statsRangeReady);
}
/** v245: el mes más viejo que se pidió (para Día y Mes). */
function statsOldestMonth() {
  return shiftMonth(todayISO().slice(0, 7), -(app.statsMonthsBack || 0));
}
/** v245: al final de Día y Mes, cargar el mes anterior solo al llegar (y un botón por si no anda). */
function statsMoreHtml() {
  if (!app.store?.loadStatsRange) return '';
  if ((app.statsMonthsBack || 0) >= 24) return '';
  return `<p class="stats-more" id="stats-more-wrap"><button type="button" class="btn" id="stats-older" data-stats-older="1">Cargar más</button></p>`;
}
function bindStatsMore() {
  const older = $('#stats-older');
  if (!older) return;
  const more = () => {
    if (app.statsLoading || statsPump) return;
    const oldest = statsOldestMonth();
    if (!statsMonthReady(oldest)) return;
    app.statsMonthsBack = Math.min(24, (app.statsMonthsBack || 0) + 1);
    render();
  };
  older.onclick = more;
  if (typeof IntersectionObserver !== 'function') return;
  // Solo sigue solo mientras el último mes pedido trajo algo; si vino vacío, queda el botón.
  if (!statsMonthHasRows(statsOldestMonth())) return;
  const watch = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    watch.disconnect();
    more();
  }, { rootMargin: '200px' });
  watch.observe(older);
}
function statsMonthHasRows(ym) {
  const me = actor();
  const staff = staffUsers(app.users);
  return statsMatchList().some((match) => String(match?.date || '').startsWith(`${ym}-`) && match.cancelled !== true && matchOrganizedBy(match, staff, me));
}
function statsMonthPickHtml() {
  return `<p class="stats-more" id="stats-pick-wrap"><button type="button" class="btn stats-action" id="stats-pick-month">Seleccionar mes</button></p>`;
}
function stubMonthBucket(key) {
  return {
    key,
    label: monthLabel(key),
    matches: 0,
    cancelled: 0,
    players: 0,
    signedAmount: 0,
    expected: 0,
    collected: 0,
    pending: 0,
    byMethod: [],
  };
}
function bindStatsMonthPick() {
  const btn = $('#stats-pick-month');
  if (btn) btn.onclick = () => openStatsMonthPick();
  const ym = app.statsScrollTo;
  if (!ym) return;
  app.statsScrollTo = '';
  const row = document.querySelector(`#stats-periods [data-period="${CSS.escape(ym)}"]`) || document.querySelector(`[data-period="${CSS.escape(ym)}"]`);
  if (row && typeof row.scrollIntoView === 'function') row.scrollIntoView({ block: 'start', behavior: 'smooth' });
}
function bindStatsMonthDetails() {
  for (const btn of document.querySelectorAll('#stats-months .stats-month-toggle')) {
    btn.onclick = () => {
      const key = btn.closest('[data-month]')?.getAttribute('data-month') || '';
      if (!key) return;
      const open = { ...(app.statsOpenMonths || {}) };
      if (open[key]) delete open[key];
      else open[key] = true;
      app.statsOpenMonths = open;
      render();
    };
  }
}
function openStatsMonthPick() {

  const today = todayISO();
  const current = today.slice(0, 7);
  openSheet(`<form id="stats-month-form">
    <h3>Seleccionar mes</h3>
    <label class="field"><span>Mes y año</span><input type="month" name="month" required max="${esc(current)}" value="${esc(current)}"></label>
    <div class="field"><div class="err" id="stats-month-err"></div></div>
    <div class="sheet-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary" type="submit">Ver mes</button></div>
  </form>`);
  const form = $('#stats-month-form');
  const err = $('#stats-month-err');
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const ym = String(new FormData(form).get('month') || '').trim();
    if (!canPickStatsMonth(ym, today)) {
      if (err) err.textContent = 'Elegí un mes que ya empezó.';
      return;
    }
    const acc = accumulatePickedMonths(app.statsPickedMonths || [], ym, today);
    app.statsPickedMonths = acc.months;
    app.statsScrollTo = ym;
    closeSheet();
    if (acc.already || acc.current) {
      const row = document.querySelector(`#stats-periods [data-period="${CSS.escape(ym)}"]`) || document.querySelector(`[data-period="${CSS.escape(ym)}"]`);
      if (row && typeof row.scrollIntoView === 'function') row.scrollIntoView({ block: 'start', behavior: 'smooth' });
      return;
    }
    render();
  });
}

function statsLoadNote() {
  if (app.statsLoading) return '<p class="hint" id="stats-loading">Cargando los partidos anteriores…</p>';
  if (app.statsError) return `<p class="hint" id="stats-load-error">${esc(app.statsError)}</p>`;
  return '';
}

function statsRosterPerson(id) {
  const person = (app.roster || []).find((row) => row.id === id);
  if (!person) return null;
  if (rosterHeldBy(person, staffActor())) return person;
  const visible = new Set(statsMatchList().map((match) => match.id));
  const seen = statsPlayerList().some((player) => playerMatchesPerson(player, person) && visible.has(player.matchId));
  return seen ? person : null;
}

function statsPlayerBody(id) {
  const live = $('#stats-q');
  const q = live ? live.value : (app.statsQuery || '');
  app.statsQuery = q;
  const browsing = app.statsBrowse === true;
  const mine = rosterForOrganizer(app.roster, staffActor());
  const requested = id ? statsRosterPerson(id) : null;
  const person = requested && !browsing ? requested : null;
  const missing = id && !requested
    ? `<div class="empty" id="stats-missing"><div class="big">👤</div><p><b>No encontramos este jugador.</b></p></div>`
    : '';
  let months = '';
  if (person) {
    const me = actor();
    const who = { uid: me.uid, name: me.name };
    const staff = staffUsers(app.users);
    const openMonths = app.statsOpenMonths || {};
    const built = playerOrganizerMonths({
      person,
      players: statsPlayerList(),
      matches: statsMatchList(),
      prices: livePrices(),
      staff,
      who,
    });
    const monthRows = built.map((row) => {
      const count = `${row.matches} ${row.matches === 1 ? 'partido' : 'partidos'}`;
      const open = openMonths[row.key] === true;
      const detailId = `stats-month-detail-${row.key}`;
      let detail = '';
      if (open) {
        const items = playerOrganizerMonthDetails({
          person,
          players: statsPlayerList(),
          matches: statsMatchList(),
          prices: livePrices(),
          venues: app.venues,
          staff,
          who,
          month: row.key,
        });
        const list = items.map((item) => {
          const payCls = item.paidKind === 'paid' ? 'is-paid'
            : item.paidKind === 'pending' ? 'is-pending'
              : item.paidKind === 'free' ? 'is-free' : 'is-unpaid';
          const body = `<div class="played-main">
              <div class="played-when">${esc(item.when)}</div>
              <div class="played-meta">${esc(item.venue)} · ${esc(item.amountText)}</div>
              ${item.promo ? `<div class="promo-badge${item.specialPromo ? ' special-badge' : ''} played-promo">${esc(item.promo)}</div>` : ''}
              <div class="played-anoto">${orgTextHtml(item.addedLabel, [{ name: item.organizerName }])}</div>
            </div>
            <span class="pay-tag ${payCls}">${esc(item.paidText)}</span>`;
          const id = String(item.matchId || '');
          if (!id) return `<li class="played-item">${body}</li>`;
          return `<li><a class="played-item" href="#/partido/${encodeURIComponent(id)}" data-match="${esc(id)}">${body}</a></li>`;
        }).join('');
        detail = `<ul class="played-list stats-month-detail" id="${esc(detailId)}">${list || '<li class="empty-wait">No hay partidos de ese mes.</li>'}</ul>`;
      }
      return `<li class="slot stats-month-slot${open ? ' is-open' : ''}" data-month="${esc(row.key)}"><button type="button" class="who stats-month-toggle" aria-expanded="${open ? 'true' : 'false'}"${open ? ` aria-controls="${esc(detailId)}"` : ''} aria-label="${open ? 'Ocultar' : 'Ver'} partidos de ${esc(row.label)}"><div class="name">${esc(row.label)}</div><div class="sub"><span>${count}</span><span>${esc(formatARS(row.paid))}</span></div></button>${detail}</li>`;
    }).join('');
    months = `
      <h2 class="section${fichaSuspended(person)}" id="stats-player">${fichaName(person, person.name)}</h2>
      <ul class="slots" id="stats-months">${monthRows || '<li class="empty-wait">No jugó partidos que organizaste.</li>'}</ul>`;
  }
  let list = '';
  if (!person) {
    if (!browsing && !q) {
      list = '';
    } else {
      const people = searchRoster(mine, q);
      const rows = people.map((item) => `<li class="slot"><a class="who" href="${statsHash('jugador', item.id)}"><div class="name${fichaSuspended(item)}">${fichaName(item, item.name)}</div></a></li>`).join('');
      list = people.length
        ? `<ul class="slots" id="stats-players">${rows}</ul>`
        : (app.rosterReady === false ? '<div class="loading" id="stats-players">Cargando…</div>' : `<p class="empty-wait" id="stats-players">${q ? 'Nadie coincide con esa búsqueda.' : 'No hay jugadores en tu agenda.'}</p>`);
    }
  }
  return `
    <label class="field roster-search stats-search"><span>Buscar</span><input id="stats-q" autocomplete="off" placeholder="Nombre o teléfono" value="${esc(q)}"></label>
    ${missing}
    ${months}
    ${list}`;
}

function listedPlayers(dayMatches) {
  const all = statsPlayerList();
  const ids = new Set();
  for (const match of dayMatches || []) {
    for (const player of countedForMoney(all, match)) ids.add(player.id);
  }
  return all.filter((player) => ids.has(player.id));
}
function dayShare(date, dayMatches, todayCounts = false) {
  const me = actor();
  return organizerDayShare({
    matches: dayMatches,
    players: listedPlayers(dayMatches),
    staff: staffUsers(app.users),
    uid: me.uid,
    name: me.name,
    saved: savedCompensation(date),
    now: Date.now(),
    todayCounts,
  });
}
// v251: hoy entra en Estadísticas (Día, Mes y Año) sin esperar al cambio de día
// cuando terminó el último partido de hoy y está el cálculo de compensación
// guardado (o, con un solo organizador, todos tienen cargado cómo pagan).
let statsTodayTimer = null;
function statsTodayCounts(now = Date.now()) {
  const today = todayISO(new Date(now));
  const matches = statsMatchList().filter((match) => match?.date === today);
  const staff = staffUsers(app.users);
  const active = matches.filter((match) => match.cancelled !== true);
  const multi = !staff.length || compensationApplies(active, staff);
  const ready = todayStatsReady({ matches, players: statsPlayerList(), multi, saved: savedCompensation(today), now });
  // Al terminar el último partido, se vuelve a mirar sin esperar otro cambio.
  const end = todayLastEnd(matches, now);
  if (!ready && Number.isFinite(end) && end > now && !statsTodayTimer) {
    statsTodayTimer = setTimeout(() => {
      statsTodayTimer = null;
      if (String(location.hash || '').startsWith('#/estadisticas')) render();
    }, Math.min(end - now + 1000, 2 ** 31 - 1));
  }
  return ready;
}
function statsDayBody(id) {
  const matches = statsMatchList().filter((match) => match?.date);
  const byDay = new Map();
  for (const match of matches) {
    if (!byDay.has(match.date)) byDay.set(match.date, []);
    byDay.get(match.date).push(match);
  }
  for (const rows of byDay.values()) {
    rows.sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')) || String(a.id).localeCompare(String(b.id)));
  }
  const me = actor();
  const todayCounts = statsTodayCounts();
  const dates = diaDatesForOrganizer({
    today: todayISO(),
    matches,
    staff: staffUsers(app.users),
    who: { uid: me.uid, name: me.name },
    todayCounts,
  });
  const staff = staffUsers(app.users);
  const mineOf = (rows) => (rows || []).filter((match) => match.cancelled !== true && matchOrganizedBy(match, staff, me));
  if (!id) {
    // v245 (pedido 19): un día se muestra cuando su mes ya está entero; los meses
    // anteriores se van sumando al bajar.
    const rows = dates.filter((date) => statsMonthReady(date.slice(0, 7))).map((date) => {
      const dayMatches = byDay.get(date) || [];
      return statsDayCardHtml(date, mineOf(dayMatches), todayCounts, { href: statsHash('dia', date), showLeftover: true }).html;
    }).join('');
    if (!rows && !statsDataReady()) return loadingHtml('stats-days');
    return `<ul class="slots" id="stats-days">${rows || '<li class="empty-wait">No hay partidos.</li>'}</ul>${statsMoreHtml()}`;
  }
  const wanted = /^\d{4}-\d{2}-\d{2}$/.test(id) ? id : (matches.find((item) => item.id === id)?.date || '');
  const allDay = byDay.get(wanted) || [];
  const dayMatches = mineOf(allDay);
  if (!dayMatches.length) return `<div class="empty"><p><b>No hay partidos ese día.</b></p><p><a class="btn" href="${statsHash('dia')}">Volver a la lista</a></p></div>`;
  const card = statsDayCardHtml(wanted, dayMatches, todayCounts, { ids: { name: 'stats-day', entitled: 'stats-entitled' }, detailMoney: true });
  return `
    <p class="hint"><a href="${statsHash('dia')}">Todos los días</a></p>
    ${card.html}
    ${statsExpenseBlock('day', wanted, card.entitled)}`;
}

function spotCountLabel(n) {
  const count = Math.max(0, Number(n) || 0);
  return `${count} ${count === 1 ? 'jugador' : 'jugadores'}`;
}

function entitledLabel(amount) {
  return `Te correspondió: ${formatARS(amount || 0)}`;
}

function statsCardWrap(inner, { href = '', keyAttr, key } = {}) {
  const who = href ? `<a class="who" href="${href}">${inner}</a>` : `<div class="who">${inner}</div>`;
  const tag = href ? 'li' : 'div';
  const cls = href ? 'slot' : 'slot stats-head';
  return `<${tag} class="${cls}" ${keyAttr}="${esc(key)}">${who}</${tag}>`;
}

function statsExpenseFigures(grain, key, entitled) {
  const range = expenseRange(grain, key, todayISO());
  const spent = range ? expenseTotal(app.expenses || [], range.from, range.to) : 0;
  const left = expenseLeftover(entitled, spent);
  return { spent, left };
}

function statsLeftoverBoxHtml(left, { id = '' } = {}) {
  const cls = left < 0 ? 'stats-leftover is-negative' : 'stats-leftover';
  const idAttr = id ? ` id="${id}"` : '';
  return `<span class="${cls}"${idAttr}>${esc(leftoverLabel())}: ${esc(formatARS(left))}</span>`;
}

function statsSpentButtonHtml(spent, { id = 'stats-spent' } = {}) {
  return `<button type="button" class="btn stats-spent" id="${id}">${esc(spentLabel())}: ${esc(formatARS(spent))}</button>`;
}

function statsCardMoneyHtml(grain, key, entitled, { showLeftover = false, detailMoney = false } = {}) {
  if (!detailMoney && !showLeftover) return '';
  const { spent, left } = statsExpenseFigures(grain, key, entitled);
  if (detailMoney) return `${statsSpentButtonHtml(spent)}${statsLeftoverBoxHtml(left, { id: 'stats-leftover' })}`;
  return statsLeftoverBoxHtml(left);
}

function statsDayCardHtml(date, mine, todayCounts, { href = '', ids = {}, showLeftover = false, detailMoney = false } = {}) {
  const times = mine.map((match) => match.time || '--:--').join(' · ');
  const count = mine.length;
  const cancelled = mine.filter((match) => match.cancelled === true).length;
  const tag = cancelled ? `<span class="tag">${cancelled === count ? 'Cancelado' : `${cancelled} cancelado${cancelled === 1 ? '' : 's'}`}</span>` : '';
  const entitled = dayShare(date, mine, todayCounts);
  const nameId = ids.name ? ` id="${ids.name}"` : '';
  const entitledId = ids.entitled ? ` id="${ids.entitled}"` : '';
  const money = statsCardMoneyHtml('day', date, entitled, { showLeftover, detailMoney });
  const inner = `<div class="name"${nameId}>${esc(capitalize(labelDate(date)))}</div><div class="sub"><span>${count} ${count === 1 ? 'partido' : 'partidos'} · ${esc(times)}</span>${tag}</div><span class="stats-entitled"${entitledId}>${esc(entitledLabel(entitled))}</span>${money}`;
  return { html: statsCardWrap(inner, { href, keyAttr: 'data-date', key: date }), entitled };
}

function statsPeriodCardHtml(bucket, entitled, wait, { href = '', ids = {}, grain = 'month', showLeftover = false, detailMoney = false } = {}) {
  const nameId = ids.name ? ` id="${ids.name}"` : '';
  const name = `<div class="name"${nameId}>${esc(bucket.label)}</div>`;
  // Mientras el período carga, no mostrar 0 partidos ni recuadros con $0 / Te quedaron en rojo.
  if (wait) return statsCardWrap(`${name}${wait}`, { href, keyAttr: 'data-period', key: bucket.key });
  const countId = ids.count ? ` id="${ids.count}"` : '';
  const signedId = ids.signed ? ` id="${ids.signed}"` : '';
  const entitledId = ids.entitled ? ` id="${ids.entitled}"` : '';
  const money = statsCardMoneyHtml(grain, bucket.key, entitled, { showLeftover, detailMoney });
  const inner = `${name}<div class="sub"${countId}><span>${periodCountLabel(bucket)}</span><span${signedId}>${esc(formatARS(bucket.signedAmount))}</span></div><span class="stats-entitled"${entitledId}>${esc(entitledLabel(entitled))}</span>${money}`;
  return statsCardWrap(inner, { href, keyAttr: 'data-period', key: bucket.key });
}


function statsExpenseBlock(grain, key, entitled) {
  const add = grain === 'year' ? '' : '<button type="button" class="btn stats-expense" id="expense-add">Ingresar gasto</button>';
  const err = app.expensesError ? `<p class="hint" id="stats-expenses-error">${esc(app.expensesError)}</p>` : '';
  if (!add && !err) return '';
  return `
    <div class="stats-expenses" id="stats-expenses">
      ${add}
      ${err}
    </div>`;
}
function bindStatsExpenses(grain, key) {
  const add = $('#expense-add');
  if (add) add.onclick = () => openExpenseForm({ grain, key });
  const spent = $('#stats-spent');
  if (spent) spent.onclick = () => openExpenseList({ grain, key });
}
function openExpenseForm({ grain, key, expense } = {}) {
  const today = todayISO();
  const fixed = grain === 'day';
  const bounds = expenseDateBounds(grain, key, today);
  const date = expense?.date || defaultExpenseDate(grain, key, today);
  const dateField = fixed
    ? `<div class="field"><span>Fecha</span><p class="expense-date-fixed" id="expense-date-label">${esc(capitalize(labelDate(date)))}</p><input type="hidden" name="date" value="${esc(date)}"></div>`
    : `<label class="field"><span>Fecha</span><input type="date" name="date" required min="${esc(bounds?.min || '')}" max="${esc(bounds?.max || '')}" value="${esc(date)}"></label>`;
  const title = expense ? 'Editar gasto' : 'Ingresar gasto';
  const amountValue = expense && Number.isFinite(Number(expense.amount)) ? String(expense.amount).replace('.', ',') : '';
  openSheet(`<form id="expense-form">
    <h3>${esc(title)}</h3>
    ${dateField}
    <label class="field"><span>Importe</span><input name="amount" type="text" inputmode="decimal" autocomplete="off" required value="${esc(amountValue)}"></label>
    <label class="field"><span>Descripción</span><input name="description" type="text" maxlength="200" required value="${esc(expense?.description || '')}"></label>
    <div class="field"><div class="err" id="expense-err"></div></div>
    <div class="sheet-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary" type="submit">Guardar</button></div>
  </form>`);
  const form = $('#expense-form');
  const err = $('#expense-err');
  const showErr = (msg) => { if (err) err.textContent = msg || ''; };
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const money = parseExpenseAmount(data.get('amount'));
    if (!money.ok) { showErr(money.error); return; }
    const desc = cleanExpenseDescription(data.get('description'));
    if (!desc.ok) { showErr(desc.error); return; }
    let picked = String(data.get('date') || '').trim();
    if (fixed) picked = date;
    if (bounds && (picked < bounds.min || picked > bounds.max)) {
      showErr('La fecha tiene que ser de ese mes.');
      return;
    }
    const payload = { date: picked, amount: money.amount, description: desc.description };
    const save = expense
      ? app.store.updateExpense(expense.id, payload)
      : app.store.addExpense(payload);
    Promise.resolve(save).then(() => {
      closeSheet();
      toast(expense ? 'Gasto actualizado' : 'Gasto guardado');
    }).catch((error) => {
      showErr(error?.message || 'No se pudo guardar el gasto.');
    });
  });
}
function openExpenseList({ grain, key } = {}) {
  const today = todayISO();
  const range = expenseRange(grain, key, today);
  const rows = range ? expensesInRange(app.expenses || [], range.from, range.to) : [];
  const canEdit = grain !== 'year';
  const items = rows.length
    ? rows.map((row) => {
        const actions = canEdit
          ? `<div class="expense-actions"><button type="button" class="btn" data-expense-edit="${esc(row.id)}">Editar</button><button type="button" class="btn danger" data-expense-del="${esc(row.id)}">Borrar</button></div>`
          : '';
        return `<li data-expense="${esc(row.id)}"><div><div class="name">${esc(numericDate(row.date))} · ${esc(formatARS(row.amount))}</div><div class="sub">${esc(row.description || '')}</div></div>${actions}</li>`;
      }).join('')
    : '<li class="empty-wait">No hay gastos en este período.</li>';
  openSheet(`<div id="expense-list-sheet">
    <h3>${esc(spentLabel(grain))}</h3>
    <ul class="expense-list" id="expense-list">${items}</ul>
    <div class="sheet-actions"><button type="button" class="btn" data-close>Cerrar</button></div>
  </div>`);
  app.refreshExpenseSheet = () => {
    if (sheet.open && $('#expense-list-sheet')) openExpenseList({ grain, key });
  };
  const list = $('#expense-list');
  if (!list || !canEdit) return;
  list.addEventListener('click', async (event) => {
    const edit = event.target.closest('[data-expense-edit]');
    if (edit) {
      const row = (app.expenses || []).find((item) => item.id === edit.getAttribute('data-expense-edit'));
      if (row) openExpenseForm({ grain, key, expense: row });
      return;
    }
    const del = event.target.closest('[data-expense-del]');
    if (!del) return;
    const row = (app.expenses || []).find((item) => item.id === del.getAttribute('data-expense-del'));
    if (!row) return;
    const ok = await askConfirm(`¿Borrar el gasto de ${formatARS(row.amount)} (${row.description})?`, { danger: true, okText: 'Borrar' });
    if (!ok) return;
    try {
      await app.store.deleteExpense(row.id);
      toast('Gasto borrado');
      if (sheet.open && $('#expense-list-sheet')) openExpenseList({ grain, key });
    } catch (error) {
      toast(error?.message || 'No se pudo borrar el gasto.');
    }
  });
}

function periodCountLabel(bucket) {
  const matches = `${bucket.matches} ${bucket.matches === 1 ? 'partido' : 'partidos'}`;
  const n = bucket.players;
  const players = `${n} ${n === 1 ? 'jugador anotado' : 'jugadores anotados'}`;
  return `${matches} · ${players}`;
}
function periodShares(grain, todayCounts = false) {
  const me = actor();
  return organizerShareByPeriod({
    matches: statsMatchList(),
    players: statsPlayerList(),
    staff: staffUsers(app.users),
    uid: me.uid,
    name: me.name,
    grain,
    savedFor: savedCompensation,
    now: Date.now(),
    todayCounts,
  });
}
function statsPeriodBody(grain, id) {
  const mode = grain === 'year' ? 'anio' : 'mes';
  const me = actor();
  const todayCounts = statsTodayCounts();
  const buckets = periodBuckets({
    matches: statsMatchList(),
    players: statsPlayerList(),
    prices: livePrices(),
    grain,
    who: { uid: me.uid, name: me.name },
    staff: staffUsers(app.users),
    now: Date.now(),
    todayCounts,
  });
  const shares = periodShares(grain, todayCounts);
  const today = todayISO();
  // v245 (pedido 19): un mes entra cuando está entero; un año, mientras le falten
  // meses, dice que el total todavía se está sumando.
  const ready = (key) => (grain === 'month' ? statsMonthReady(key) : yearMonths(key, today).every((ym) => statsMonthReady(ym)));
  const partialNote = (key) => (grain === 'year' && !ready(key) ? '<span class="hint stats-partial">Sumando los meses… el total puede cambiar</span>' : '');
  if (!id) {
    const shown = grain === 'month'
      ? shownStatsMonths(today, app.statsPickedMonths || []).map((key) => buckets.find((bucket) => bucket.key === key) || stubMonthBucket(key))
      : buckets;
    const rows = shown.map((bucket) => {
      const wait = grain === 'month' && !ready(bucket.key) ? '<span class="hint">Cargando el mes…</span>' : partialNote(bucket.key);
      return statsPeriodCardHtml(bucket, shares.get(bucket.key) || 0, wait, { href: statsHash(mode, bucket.key), grain, showLeftover: grain === 'month' });
    }).join('');
    const more = grain === 'month' ? statsMonthPickHtml() : '';
    if (!rows && !statsDataReady()) return loadingHtml('stats-periods');
    return `<ul class="slots" id="stats-periods">${rows || '<li class="empty-wait">No hay partidos.</li>'}</ul>${more}`;
  }
  if (grain === 'month' && canPickStatsMonth(id, today)) {
    const acc = accumulatePickedMonths(app.statsPickedMonths || [], id, today);
    app.statsPickedMonths = acc.months;
  }
  const bucket = buckets.find((item) => item.key === id) || (grain === 'month' && canPickStatsMonth(id, today) ? stubMonthBucket(id) : null);
  if (!bucket) return `<div class="empty"><p><b>No hay datos de ese período.</b></p><p><a class="btn" href="${statsHash(mode)}">Volver a la lista</a></p></div>`;
  const entitled = shares.get(bucket.key) || 0;
  const wait = ready(bucket.key) ? '' : `<span id="stats-partial">${partialNote(bucket.key) || '<span class="hint">Cargando el mes…</span>'}</span>`;
  const card = statsPeriodCardHtml(bucket, entitled, wait, { ids: { name: 'stats-period', count: 'stats-period-count', signed: 'stats-signed', entitled: 'stats-entitled' }, grain, detailMoney: true });
  return `
    <p class="hint"><a href="${statsHash(mode)}">Todos</a></p>
    ${card}
    ${wait ? '' : statsExpenseBlock(grain, bucket.key, entitled)}`;
}

async function resolveAwaiting(playerId, ids, accept) {
  const player = app.players.find((item) => item.id === playerId);
  if (!player) return;
  const wanted = new Set(ids);
  const mine = awaitingItems(player).filter((item) => wanted.has(item.id) && item.toUid === actor().uid);
  const rest = awaitingItems(player).filter((item) => !mine.some((row) => row.id === item.id));
  if (!mine.length) return;
  if (!accept) {
    await app.store.updatePlayer(playerId, { awaiting: rest.length ? rest : null });
    for (const item of mine) {
      await app.store.logPlayerPago(playerId, {
        type: 'pago rechazado',
        method: item.kind === 'transfer' ? 'transferencia' : item.kind === 'credit' ? 'credito' : 'efectivo',
        amount: item.amount,
        paidTo: item.to,
        detail: 'No lo recibí',
      });
    }
    return;
  }
  const [plan] = planRows({
    rows: [{
      due: amountOwed(player, { players: app.players, roster: app.roster, matches: knownMatches(), prices: livePrices(), ...rosterGate() }),
      signupName: player.signedUpWithName || player.addedBy || '',
      parts: mine.map((item) => ({ kind: item.kind, amount: item.amount, name: item.to, uid: item.toUid, confirmed: true })),
    }],
    debts: olderDebts(player, [player.id]),
  });
  const prev = paymentParts(player);
  let cash = prev.cash;
  let transfer = prev.transfer;
  let credit = prev.credit;
  let cashTo = player.cashTo || '';
  let transferTo = player.transferTo || '';
  let creditTo = player.creditTo || '';
  // v299: lo que ya estaba cobrado por transferencia (un solo cobrador o varios) se conserva con su cobrador;
  // lo que se confirma se suma a su cobrador y no pisa al otro.
  const transferBits = paymentShares(player).filter((share) => share.kind === 'transfer').map((share) => ({ to: share.name, amount: share.amount }));
  for (const slice of plan.applied.used) {
    if (slice.kind === 'cash') { cash = roundMoney(cash + slice.amount); cashTo = slice.name; }
    else if (slice.kind === 'transfer') {
      transfer = roundMoney(transfer + slice.amount);
      const same = transferBits.find((bit) => sameCollector(bit.to, slice.name));
      if (same) same.amount = roundMoney(same.amount + slice.amount);
      else transferBits.push({ to: slice.name, amount: slice.amount });
      transferTo = transferBits.length === 1 ? transferBits[0].to : transferTo;
    } else { credit = roundMoney(credit + slice.amount); creditTo = slice.name; }
  }
  await app.store.setPayment(playerId, {
    paid: true, split: true, freePlay: false,
    cash, transfer, pendingTransfer: prev.pending, fromCredit: credit,
    cashTo: cash > 0 ? cashTo : null,
    transferTo: transferBits.length <= 1 && transfer > 0 ? (transferBits[0]?.to || transferTo) : null,
    transferParts: transferBits.length > 1 ? transferBits : null,
    pendingTo: prev.pending > 0 ? player.pendingTo : null,
    creditTo: credit > 0 ? creditTo : null,
    awaiting: rest.length ? rest : null,
  }, app.who);
  for (const item of plan.applied.credits || []) {
    // v300e: el saldo a favor es con el organizador que anotó al jugador, no con quien confirma el cobro.
    const owner = creditRecipient(player);
    const organizerUid = owner.uid || item.uid || actor().uid;
    const organizerName = owner.uid ? owner.name : item.name;
    const pendingMatch = player?.matchId ? knownMatches().find((m) => m.id === player.matchId) || null : null;
    await app.store.adjustCredit({ personKey: creditKeyFor(player, organizerUid), organizerUid, organizerName, name: player.name, rosterId: player.rosterId || '', delta: item.amount, reason: 'Sobrante de pago a crédito', match: pendingMatch }, app.who);
    await app.store.recordCreditLoad({ match: null, player: { ...player, creditTo: organizerName }, amount: item.amount, solo: true });
  }
  for (const item of plan.applied.settlements || []) {
    const who = app.players.find((row) => row.id === item.id);
    if (!who) continue;
    const old = paymentParts(who);
    await app.store.setPayment(who.id, {
      paid: true, split: true, freePlay: false,
      cash: item.kind === 'cash' ? roundMoney(old.cash + item.amount) : old.cash,
      transfer: item.kind === 'transfer' ? roundMoney(old.transfer + item.amount) : old.transfer,
      pendingTransfer: old.pending,
      fromCredit: item.kind === 'credit' ? roundMoney(old.credit + item.amount) : old.credit,
      cashTo: item.kind === 'cash' ? item.name : who.cashTo,
      transferTo: item.kind === 'transfer' ? item.name : who.transferTo,
      pendingTo: who.pendingTo,
      creditTo: item.kind === 'credit' ? item.name : who.creditTo,
    }, app.who);
  }
}

function renderRegistro(r) {
  const section = r.section === 'pagos' ? 'pagos' : 'partidos';
  if (!app.logRange) app.logRange = { from: '', to: '' };
  const range = app.logRange;
  const filterCount = (range.from || range.to) ? 1 : 0;
  const rows = (app.log || []).filter((entry) => entry.section === section && canSeeLog(entry, actor().uid, app.matches));
  const list = rows.length
    ? `<ul class="slots" id="log-list">${rows.map((entry) => `
      <li class="slot log-row">
        <div class="who">
          <div class="name">${esc(MOVE_LOG_TYPES.includes(entry.type) ? MOVE_LOG_TYPES[0] : entry.type)}</div>
          <div class="sub"><span>${esc(logWhen(entry))}</span>${section === 'pagos' && entry.actorName ? `<span>Registró: ${orgNameHtml(entry.actorName, entry.actorUid)}</span>` : `<span>${orgNameHtml(entry.actorName || '', entry.actorUid)}</span>`}${section === 'pagos' && entry.paidTo ? `<span>Cobró: ${orgNameHtml(entry.paidTo)}</span>` : ''}</div>
          <div class="sub">${esc(logText(entry))}</div>
        </div>
      </li>`).join('')}</ul>`
    : (!app.logError && app.logReady === false
      ? '<div class="loading" id="log-loading">Cargando…</div>'
      : `<p class="empty-wait" id="log-empty">${app.logError ? esc(app.logError) : 'No hay registros en estas fechas.'}</p>`);
  const bar = '<div class="history-stick log-stick" id="log-stick">'
    + '<div class="roster-filterbar history-filterbar log-filterbar" id="log-filterbar" role="toolbar" aria-label="Filtros del registro">'
    + '<button type="button" class="btn chip filters-btn' + (filterCount ? ' on' : '') + '" id="log-filters-open" aria-haspopup="dialog">' + ICON.sliders + '<span id="log-filters-label">Filtros' + (filterCount ? ' (' + filterCount + ')' : '') + '</span></button>'
    + '</div></div>';
  if (!replaceView(`
    <div id="log-view">
      <h2 class="section" id="log-title">Registro de movimientos</h2>
      ${bar}
      <div class="seg stats-seg" id="log-mode">
        <a class="btn ${section === 'partidos' ? 'primary' : ''}" href="#/registro/partidos"${section === 'partidos' ? ' aria-current="page"' : ''}>Partidos</a>
        <a class="btn ${section === 'pagos' ? 'primary' : ''}" href="#/registro/pagos"${section === 'pagos' ? ' aria-current="page"' : ''}>Pagos</a>
      </div>
      ${list}
      ${logOlderDone(section) ? '' : '<div class="log-more" id="log-more" aria-hidden="true"></div>'}
    </div>`)) return;
  const openLogFilters = () => {
    const cur = app.logRange || { from: '', to: '' };
    openSheet(`
      <form id="log-range" class="log-filters-form" novalidate>
        <h3>Filtros</h3>
        <div class="log-range">
          <label class="field"><span>Desde</span><input type="date" id="log-from" value="${esc(cur.from || '')}" aria-label="Desde"></label>
          <label class="field"><span>Hasta</span><input type="date" id="log-to" value="${esc(cur.to || '')}" aria-label="Hasta"></label>
        </div>
        <div class="err" id="log-range-err"></div>
        <div class="sheet-actions">
          <button type="button" class="btn" id="log-clear">Limpiar filtros</button>
          <button type="submit" class="btn primary" id="log-apply">Ver</button>
        </div>
      </form>`);
    const form = $('#log-range');
    if (!form) return;
    form.onsubmit = (e) => {
      e.preventDefault();
      const from = $('#log-from').value || '';
      const to = $('#log-to').value || '';
      if (from && to && from > to) {
        const err = $('#log-range-err');
        if (err) err.textContent = 'La fecha «Desde» no puede ser mayor que «Hasta».';
        return;
      }
      app.logRange = { from, to };
      app.logOlderDone = {};
      app.store?.setLogRange?.(app.logRange);
      closeSheet();
      render();
    };
    const clearBtn = $('#log-clear');
    if (clearBtn) clearBtn.onclick = () => {
      app.logRange = { from: '', to: '' };
      app.logOlderDone = {};
      app.store?.setLogRange?.(app.logRange);
      closeSheet();
      render();
    };
  };
  if ($('#log-filters-open')) $('#log-filters-open').onclick = openLogFilters;
  // v318: al llegar al final, se cargan más días hacia atrás (como Jugadores e Historial).
  if (!app.logScrollBound) {
    app.logScrollBound = true;
    window.addEventListener('scroll', () => { void logNearEnd(); }, { passive: true });
  }
  requestAnimationFrame(() => { void logNearEnd(); });
}

function logOlderDone(section) {
  return !!(app.logOlderDone && app.logOlderDone[section]);
}

/** v318: Registro carga bloques de días anteriores al llegar al final de la lista. */
async function logNearEnd() {
  const r = route();
  if (r.name !== 'registro' || !$('#log-more') || app.logMoreBusy) return;
  if (app.logReady === false || app.logError) return;
  const section = r.section === 'pagos' ? 'pagos' : 'partidos';
  if (logOlderDone(section)) return;
  const scroller = document.scrollingElement || document.documentElement;
  const remain = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
  if (remain >= 800) return;
  if (typeof app.store?.loadOlderLog !== 'function') return;
  app.logMoreBusy = true;
  const range = app.logRange || { from: '', to: '' };
  try {
    // v319: cursor: suma solo los siguientes 50 registros anteriores, sin releer los cargados.
    const res = await app.store.loadOlderLog(range, section);
    if (route().name !== 'registro') return;
    if (!res || res.done) {
      app.logOlderDone = { ...(app.logOlderDone || {}), [section]: true };
      $('#log-more')?.remove();
      return;
    }
    if (res.added) render();
  } catch {
    app.logOlderDone = { ...(app.logOlderDone || {}), [section]: true };
    $('#log-more')?.remove();
  } finally {
    app.logMoreBusy = false;
    // Si la página no sumó filas visibles (p. ej. de la otra sección), se sigue con la próxima.
    requestAnimationFrame(() => { void logNearEnd(); });
  }
}

function renderUsers() {
  if (app.role !== 'admin') {
    replaceView(`<div class="empty"><div class="big">🔒</div><p><b>Solo el administrador puede crear o desactivar organizadores.</b></p><p class="small">Los partidos, los jugadores, los pagos y el plantel los pueden editar los dos.</p></div>`);
    return;
  }
  ensureOrgColorsSaved();
  const colors = orgColors();
  const rows = (app.users || []).map((user) => {
    const tint = orgColorAttrs(colors[user.uid] || '');
    return `
    <li class="slot user-card" data-user="${esc(user.uid)}">
      <div class="who">
        <div class="name${tint.cls ? ` ${tint.cls}` : ''}"${tint.style ? ` style="${esc(tint.style)}"` : ''}>${esc(user.name)}</div>
        <div class="sub">${esc(user.email)} · ${user.role === 'admin' ? 'Administrador' : 'Organizador'}${user.active ? '' : ' · desactivado'}</div>
      </div>
      ${user.role === 'organizer' ? `<button type="button" class="btn" data-user-active="${esc(user.uid)}">${user.active ? 'Desactivar' : 'Activar'}</button>` : ''}
      ${user.role === 'organizer' ? `<button type="button" class="btn danger" data-user-del="${esc(user.uid)}">Borrar</button>` : ''}
      ${colors[user.uid] ? orgColorPickerHtml(user, colors) : ''}
    </li>`;
  }).join('');
  if (!replaceView(`
    <h2 class="section">Organizadores</h2>
    <p class="hint roster-lead">Esta es la única diferencia con los organizadores: crear, desactivar o borrar sus cuentas, y elegir su color (el de lo que cobró, en la tarjeta del jugador). El rol no se cambia. En los partidos pueden lo mismo.</p>
    <ul class="slots" id="user-list">${rows || (app.session?.usersReady === false ? '<li class="loading" id="users-loading">Cargando…</li>' : '<li class="empty-wait">No hay usuarios.</li>')}</ul>
    <form id="user-form" class="user-form" novalidate>
      <h2 class="section">Nuevo organizador</h2>
      <label class="field"><span>Nombre</span><input name="name" maxlength="40" autocomplete="off" autocapitalize="words" data-cap-words="1" placeholder="Ej: Lucía"></label>
      <label class="field"><span>Mail</span><input name="email" type="email" autocomplete="off" placeholder="lucia@correo.com"></label>
      <label class="field"><span>Contraseña</span><input name="password" type="password" autocomplete="new-password" placeholder="Al menos 6 caracteres"></label>
      <div class="field"><div class="err" id="user-err"></div></div>
      <button class="btn primary" type="submit">Crear organizador</button>
    </form>`)) return;
  $('#user-form').onsubmit = (e) => {
    e.preventDefault();
    const form = e.target;
    Promise.resolve(app.session.createOrganizer({ name: capitalizeWords(form.name.value.trim()), email: form.email.value, password: form.password.value }))
      .then(() => { form.reset(); toast('Organizador creado'); renderUsers(); })
      .catch((error) => { $('#user-err').textContent = error?.message || 'No se pudo crear'; });
  };
  $('#user-list').onclick = async (e) => {
    const pick = e.target.closest('[data-org-color-pick]');
    if (pick) {
      const record = orgColorRecord({ ...orgColors(), [pick.dataset.orgColorPick]: pick.dataset.color }, app.users);
      Promise.resolve(app.store?.setOrgColors?.(record)).then((saved) => {
        app.orgColorsSaved = saved || record;
        toast('Color guardado');
        renderUsers();
      }).catch((error) => toast(isPermissionDenied(error) ? 'Solo el administrador puede cambiar los colores.' : (error?.message || 'No se pudo guardar el color.')));
      return;
    }
    const toggle = e.target.closest('[data-user-active]');
    if (toggle) {
      const user = app.users.find((item) => item.uid === toggle.dataset.userActive);
      if (!user) return;
      Promise.resolve(app.session.setOrganizerActive(user.uid, !user.active)).then(() => renderUsers()).catch((error) => toast(error?.message || 'No se pudo cambiar'));
      return;
    }
    const del = e.target.closest('[data-user-del]');
    if (!del) return;
    const user = app.users.find((item) => item.uid === del.dataset.userDel);
    if (!user || !(await askConfirm(`¿Borrar a ${user.name}? La cuenta de acceso queda en Firebase hasta que la borres en la consola.`, { danger: true }))) return;
    Promise.resolve(app.session.deleteOrganizer(user.uid)).then(() => renderUsers()).catch((error) => toast(error?.message || 'No se pudo borrar'));
  };
}

let levelCaretIntent = null;

/** v286: contactos de este organizador, sin el que ya está abierto. */
function mergeCandidates(exceptId = '') {
  return ownHeldContacts(app.roster || [], actor()).filter((row) => row.id !== exceptId);
}

function rosterLockFlag(id) {
  const locks = app.rosterLocks || app.store?.state?.rosterLocks || {};
  return !!locks[id];
}


async function runMergeRoster(keep, drop, payload, err) {
  try {
    // v304: unir fichas mueve comportamiento, historial de suspensiones y notas: se esperan si todavía no llegaron.
    if (typeof app.store.ensureDataReady === 'function') await app.store.ensureDataReady(['profile']);
    await app.store.mergeRoster(keep.id, drop.id, payload);
    closeSheet();
    toast(`Se unieron ${drop.name} y ${keep.name}`);
    location.hash = `#/jugador/${encodeURIComponent(keep.id)}`;
  } catch (error) {
    const msg = error?.message || error?.code || 'No se pudo unir.';
    if (err) err.textContent = msg;
    else toast(msg);
  }
}

function openMergePayments(keep, drop, name, phone, overlaps, bothPaid) {
  const others = (overlaps || []).filter((row) => !bothPaid.some((item) => item.matchId === row.matchId));
  const paidRows = bothPaid.map((row, i) => {
    const keepPay = paymentChoiceLabel(row.keepPlayer);
    const dropPay = paymentChoiceLabel(row.dropPlayer);
    return `<fieldset class="merge-set merge-pay">
      <legend>${esc(row.label || 'Partido')}</legend>
      <label class="merge-pick"><input type="radio" name="pay-${esc(row.matchId)}" value="keep" ${i === 0 ? 'checked' : 'checked'}><span><b>${esc(keep.name)}</b><small>${esc(keepPay)}</small></span></label>
      <label class="merge-pick"><input type="radio" name="pay-${esc(row.matchId)}" value="drop"><span><b>${esc(drop.name)}</b><small>${esc(dropPay)}</small></span></label>
    </fieldset>`;
  }).join('');
  const extra = others.length
    ? `<p class="hint">También están los dos en: ${esc(others.map((row) => row.label).join(', '))}. En esos queda uno solo.</p>`
    : '';
  openSheet(`
    <form id="merge-pay-form">
      <h3>Elegí qué pago queda</h3>
      <p class="hint">En estos partidos los dos contactos ya tienen un pago. Se conserva uno solo; el otro no se suma.</p>
      ${paidRows}
      ${extra}
      <p class="error" id="merge-pay-err"></p>
      <div class="sheet-actions">
        <button type="button" class="btn" data-close>Cancelar</button>
        <button type="submit" class="btn primary">Unir</button>
      </div>
    </form>`);
  const form = $('#merge-pay-form');
  form.onsubmit = async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const paymentChoices = {};
    for (const row of bothPaid) {
      const pick = data.get(`pay-${row.matchId}`);
      if (pick !== 'keep' && pick !== 'drop') {
        const err = $('#merge-pay-err');
        if (err) err.textContent = 'Elegí un pago en cada partido.';
        return;
      }
      paymentChoices[row.matchId] = pick;
    }
    await runMergeRoster(keep, drop, { name, phone, paymentChoices }, $('#merge-pay-err'));
  };
}

function openMergePicker(person) {
  const others = mergeCandidates(person.id);
  if (!others.length) {
    toast('No hay otro contacto en tu agenda para unir.');
    return;
  }
  const paint = (query) => {
    const q = foldText(query);
    const rows = others.filter((row) => {
      if (!q) return true;
      return foldText(row.name).includes(q)
        || foldText(row.phone || '').includes(q)
        || displayFromWa(row.phone || '').includes(String(query || '').trim());
    });
    if (!rows.length) return '<li class="empty-wait">No hay coincidencias.</li>';
    return rows.map((row) => {
      const phone = row.phone ? esc(displayFromWa(row.phone)) : 'Sin número';
      return `<li><button type="button" class="roster-hit" data-merge-pick="${esc(row.id)}"><b>${esc(row.name)}</b><small>${phone}</small></button></li>`;
    }).join('');
  };
  openSheet(`
    <h3>Unir con otro contacto</h3>
    <p class="hint">Elegí el duplicado de ${esc(person.name)}. Solo aparecen contactos de tu agenda.</p>
    <label class="field"><span>Buscar</span><input id="merge-find" autocomplete="off" placeholder="Nombre o teléfono"></label>
    <ul class="hits" id="merge-hits">${paint('')}</ul>
    <div class="sheet-actions"><button type="button" class="btn" data-close>Cancelar</button></div>`);
  const input = $('#merge-find');
  const hits = $('#merge-hits');
  const bind = () => {
    hits.querySelectorAll('[data-merge-pick]').forEach((btn) => {
      btn.onclick = () => {
        const other = others.find((row) => row.id === btn.dataset.mergePick);
        if (other) openMergeFields(person, other);
      };
    });
  };
  bind();
  if (input) input.addEventListener('input', () => {
    hits.innerHTML = paint(input.value);
    bind();
  });
}

function openMergeFields(keep, drop) {
  const early = mergeBlockReason({ keep, drop, actor: actor() });
  if (early && early.code !== 'merge-same') {
    closeSheet();
    toast(early.message);
    return;
  }
  const phoneK = keep.phone ? displayFromWa(keep.phone) : 'Sin número';
  const phoneD = drop.phone ? displayFromWa(drop.phone) : 'Sin número';
  openSheet(`
    <form id="merge-form">
      <h3>Unir contactos</h3>
      <p class="hint">Se mantiene la ficha de ${esc(keep.name)}. Elegí qué nombre y qué teléfono quedan. Lo del otro contacto pasa a esa ficha y el duplicado se borra.</p>
      <fieldset class="merge-set">
        <legend>Nombre</legend>
        <label class="merge-pick"><input type="radio" name="merge-name" value="keep" checked><span><b>${esc(keep.name)}</b><small>${esc(phoneK)}</small></span></label>
        <label class="merge-pick"><input type="radio" name="merge-name" value="drop"><span><b>${esc(drop.name)}</b><small>${esc(phoneD)}</small></span></label>
      </fieldset>
      <fieldset class="merge-set">
        <legend>Teléfono</legend>
        <label class="merge-pick"><input type="radio" name="merge-phone" value="keep" checked><span><b>${esc(phoneK)}</b><small>${esc(keep.name)}</small></span></label>
        <label class="merge-pick"><input type="radio" name="merge-phone" value="drop"><span><b>${esc(phoneD)}</b><small>${esc(drop.name)}</small></span></label>
      </fieldset>
      <p class="error" id="merge-err"></p>
      <div class="sheet-actions">
        <button type="button" class="btn" data-close>Cancelar</button>
        <button type="submit" class="btn primary" id="merge-go">Unir</button>
      </div>
    </form>`);
  const form = $('#merge-form');
  form.onsubmit = async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const name = data.get('merge-name') === 'drop' ? drop.name : keep.name;
    const phone = data.get('merge-phone') === 'drop' ? (drop.phone || '') : (keep.phone || '');
    const err = $('#merge-err');
    if (err) err.textContent = '';
    const overlaps = overlapMatches(keep.id, drop.id, app.players || [], app.matches || []);
    const blocked = mergeBlockReason({ keep, drop, actor: actor(), phone });
    if (blocked) {
      if (err) err.textContent = blocked.message;
      else toast(blocked.message);
      return;
    }
    const bothPaid = bothPaidOverlaps(overlaps);
    if (bothPaid.length) {
      openMergePayments(keep, drop, name, phone, overlaps, bothPaid);
      return;
    }
    if (overlaps.length) {
      const ok = await askConfirm(overlapAsk(overlaps), { okText: 'Unir igual' });
      if (!ok) return;
    }
    await runMergeRoster(keep, drop, { name, phone }, err);
  };
}

function renderDuplicateSearch() {
  const people = ownHeldContacts(app.roster || [], actor());
  const pairs = duplicateContactPairs(people);
  const rows = pairs.map((pair) => {
    const phoneA = pair.a.phone ? displayFromWa(pair.a.phone) : 'Sin número';
    const phoneB = pair.b.phone ? displayFromWa(pair.b.phone) : 'Sin número';
    return `<li class="slot merge-dup">
      <div class="who">
        <div class="name">${esc(pair.a.name)}</div>
        <div class="sub">${esc(phoneA)}</div>
        <div class="name">${esc(pair.b.name)}</div>
        <div class="sub">${esc(phoneB)}</div>
      </div>
      <button type="button" class="btn primary" data-merge-pair="${esc(pair.a.id)}|${esc(pair.b.id)}">Unir</button>
    </li>`;
  }).join('');
  replaceView(`
    <h2 class="section">Jugadores duplicados</h2>
    <p class="hint">Pares de tu agenda con un nombre parecido. Al unir podés elegir qué nombre y qué teléfono quedan.</p>
    ${rows ? `<ul class="list" id="dup-list">${rows}</ul>` : '<div class="empty"><p>No encontramos contactos parecidos en tu agenda.</p></div>'}
    <div class="actionbar"><div class="actionbar-inner">
      <a class="btn" href="#/jugadores">Volver a Jugadores</a>
    </div></div>`);
  document.querySelectorAll('[data-merge-pair]').forEach((btn) => {
    btn.onclick = () => {
      const [a, b] = String(btn.dataset.mergePair || '').split('|');
      const keep = people.find((row) => row.id === a);
      const drop = people.find((row) => row.id === b);
      if (keep && drop) openMergeFields(keep, drop);
    };
  });
}

function renderProfile(id) {
  // v305: si la ficha se unió con otra (ej. invitado al que se le carga un WhatsApp ya existente),
  // sigue rosterRedirects en vez de mostrar un instante «No tenés acceso».
  const targetId = followRosterRedirect(id, app.rosterRedirects) || id;
  if (targetId !== id) {
    if (app.profileViaMatchId === id) app.profileViaMatchId = targetId;
    if (location.hash === `#/jugador/${encodeURIComponent(id)}` || location.hash === `#/jugador/${id}`) {
      history.replaceState(null, '', `#/jugador/${encodeURIComponent(targetId)}`);
    }
  }
  const person = app.roster.find((r) => r.id === targetId);
  if (!person && app.mergingRosterId && (app.mergingRosterId === id || app.mergingRosterId === targetId)) {
    showGuestLoading();
    return;
  }
  const fromMatch = app.profileViaMatchId === targetId;
  // v252: el link llegó antes que Jugadores: «Cargando…», no «NO TENÉS ACCESO» un instante.
  const linkView = playerLinkView({ person, held: !!person && rosterHeldBy(person, actor()), fromMatch, rosterReady: app.rosterReady });
  if (linkView !== 'profile') {
    app.signupDraft = null;
    if (linkView === 'signup') renderPlayerSignup(person);
    else if (linkView === 'loading') showGuestLoading();
    else showAnonymousDenial();
    return;
  }
  if (!person) {
    app.signupDraft = null;
    replaceView(`<div class="empty"><div class="big">👤</div><p><b>No encontramos este jugador.</b></p><p class="small">${app.rosterError ? esc(app.rosterError) : 'Puede que lo hayan borrado de Jugadores.'}</p><p><a class="btn" href="#/jugadores">Volver a Jugadores</a></p></div>`);
    return;
  }
  const positions = new Set(person.positions || []);
  const level = storedLevel(person.level);
  const own = canEditRoster(person, actor());
  // v298: en la ficha de otro organizador, el nivel se edita como el apodo propio (names.{uid}.level).
  const levelPrivate = !own && canEditRosterNick(person, actorWithRole());
  const levelOk = own || levelPrivate;
  const lockNote = own ? '' : `<p class="hint edit-lock" id="edit-lock">${esc(EDIT_LOCK_TEXT)}</p>`;
  const money = profileMoney(person);
  const conduct = behaviorCard(person);
  const painted = replaceView(`
    <article id="profile">
      <div class="name-share">
        <h2 class="section${fichaSuspended(person)}">${fichaName(person, person.name)}</h2>
        ${playerShareButton('profile-share')}
        ${playerMoreControl('profile-more', money.panel, person.id)}
      </div>
      ${money.panel.nickHtml}
      ${own ? `<label class="field profile-name"><span>Nombre</span><input id="profile-name" maxlength="60" autocomplete="name" autocapitalize="words" data-cap-words="1" value="${esc(person.name)}"></label>` : ''}
      <div class="phone-row">
        <p class="profile-phone" id="profile-phone">${person.phone ? esc(displayFromWa(person.phone)) : phoneHidden(person) ? esc(PRIVATE_WA_TEXT) : 'Sin número'}</p>
        ${person.phone && person.hasPhone && person.phoneOwnerUid === actor().uid ? waShareControl('phone-share', { checked: person.phoneShared === true }) : ''}
      </div>
      ${lockNote}
      ${person.phone
        ? `<a class="btn profile-wa" id="profile-wa" href="${esc(waHref(person.phone))}" target="_blank" rel="noopener">${ICON.wa}WhatsApp</a>`
        : phoneHidden(person)
          ? `<button type="button" class="btn profile-wa" id="profile-wa" disabled>${ICON.wa}${esc(PRIVATE_WA_TEXT)}</button>`
          : `<button type="button" class="btn profile-add-phone" id="profile-add-phone"${own ? '' : ' disabled'}>Cargar WhatsApp</button>`}
      ${partidosSection(person)}
      ${friendsSection(person)}
      <section class="profile-block">
        <h2>Nivel de juego</h2>
        <div class="stepper">
          <button type="button" class="btn" id="level-down" aria-label="Bajar nivel" ${!levelOk || stepLevel(level, -1) == null ? 'disabled' : ''}>−</button>
          <input id="level-val" inputmode="decimal" autocomplete="off" maxlength="4" pattern="\\d{1,2}([.,]\\d)?" placeholder="Ej: 6,8" aria-label="Nivel de juego" value="${esc(level == null ? '' : formatLevel(level))}"${levelOk ? '' : ' disabled'}>
          <button type="button" class="btn" id="level-up" aria-label="Subir nivel" ${!levelOk || stepLevel(level, 1) == null ? 'disabled' : ''}>+</button>
        </div>
        ${levelPrivate ? `<div class="small muted" id="level-own-hint">${esc(LEVEL_OWN_HINT)}</div>` : ''}
      </section>
      <section class="profile-block">
        <h2>Posiciones</h2>
        <div class="chips" id="positions">${POSITIONS.map((pos) => `<button type="button" class="btn chip ${positions.has(pos) ? 'on' : ''}" data-pos="${esc(pos)}"${own ? '' : ' disabled'}>${esc(pos)}</button>`).join('')}</div>
      </section>
      ${monthPlayedSection(person)}
      ${money.html}
      ${conduct.html}
    </article>`);
  if (app.wantPhoneForm) {
    app.wantPhoneForm = false;
    if (!person.phone && !phoneHidden(person)) openPhoneForm(person);
  }
  if (!painted) return;
  bindPlayerPanel($('#profile'), null, person, PROFILE_PANEL, money.panel);
  bindSuspensionControls($('#profile'), conduct.rosterId, conduct.card);
  bindBehavior($('#profile'), person);
  const profileShare = $('#profile-share');
  if (profileShare) profileShare.onclick = () => copyPlayerLink(person.id);
  bindPlayerMore('profile-more', { rosterId: person.id, phone: person.phone || '', person, panel: money.panel });
  const addPhone = $('#profile-add-phone');
  if (addPhone && own) addPhone.onclick = () => openPhoneForm(person);
  const profileName = $('#profile-name');
  if (profileName && own) profileName.addEventListener('change', () => {
    const name = profileName.value.trim().replace(/\s+/g, ' ');
    if (!name) { profileName.value = person.name; return; }
    if (name === person.name) return;
    Promise.resolve(app.store.updateRoster(person.id, { name })).catch((error) => {
      profileName.value = person.name;
      if (error?.code === 'already-in-match') toast(error.message || ALREADY_IN_MATCH);
      else if (isRosterDenied(error)) showError(`${ROSTER_DENIED_WRITE} El perfil no se guardó.`);
      else toast(saveErrorText(error, 'No se pudo guardar: ' + (error?.code || error?.message || error)));
    });
  });
  const share = $('#phone-share');
  if (share) share.onchange = () => run(app.store.setPhoneShared({ rosterId: person.id }, share.checked));
  const saveLevel = (value) => {
    if (!levelPrivate) { saveProfile(person.id, { level: value }); return; }
    Promise.resolve(app.store.setRosterLevel(person.id, value)).catch((error) => {
      if (isRosterDenied(error)) showError(`${ROSTER_DENIED_WRITE} El nivel no se guardó.`);
      else toast(saveErrorText(error, 'No se pudo guardar: ' + (error?.code || error?.message || error)));
    });
  };
  const levelInput = $('#level-val');
  const levelBase = () => {
    const parsed = parseLevel(levelInput?.value ?? '');
    return parsed.ok ? parsed.level : level;
  };
  const rememberLevelCaret = () => {
    if (!levelInput || document.activeElement !== levelInput) return;
    const caret = levelInput.selectionStart ?? 0;
    levelCaretIntent = { id: person.id, caret, side: levelStepSide(levelInput.value, caret) };
    syncLevelButtons();
  };
  const levelCaret = () => {
    if (levelInput && document.activeElement === levelInput) return levelInput.selectionStart ?? 0;
    if (levelCaretIntent?.id === person.id && Number.isFinite(levelCaretIntent.caret)) return levelCaretIntent.caret;
    return 0;
  };
  function syncLevelButtons() {
    const base = levelBase();
    const side = levelStepSide(levelInput?.value ?? '', levelCaret());
    const down = $('#level-down');
    const up = $('#level-up');
    if (down) down.disabled = !levelOk || stepLevel(base, -1, side) == null;
    if (up) up.disabled = !levelOk || stepLevel(base, 1, side) == null;
  }
  const nudgeLevel = (dir) => {
    if (!levelOk || !levelInput) return;
    const caret = levelCaret();
    const side = levelStepSide(levelInput.value, caret);
    const next = stepLevel(levelBase(), dir, side);
    if (next == null) return;
    const formatted = formatLevel(next);
    const kept = levelCaretAfterStep(levelInput.value, caret, formatted);
    levelCaretIntent = { id: person.id, caret: kept, side: levelStepSide(formatted, kept) };
    // v308: mostrar el nuevo nivel enseguida (el perfil no se vuelve a dibujar si un campo tiene el foco).
    levelInput.value = formatted;
    saveLevel(next);
    syncLevelButtons();
    const again = $('#level-val');
    if (again) {
      try { again.setSelectionRange(kept, kept); } catch { /* sin foco el navegador puede ignorarlo */ }
    }
  };
  if (levelInput && levelOk) {
    levelInput.addEventListener('input', () => {
      const next = filterLevelTyping(levelInput.value);
      if (next !== levelInput.value) {
        const pos = levelInput.selectionStart;
        levelInput.value = next;
        try { levelInput.setSelectionRange(pos, pos); } catch { /* el navegador puede rechazar el rango */ }
      }
      rememberLevelCaret();
      syncLevelButtons();
    });
    levelInput.addEventListener('keyup', rememberLevelCaret);
    levelInput.addEventListener('click', rememberLevelCaret);
    levelInput.addEventListener('pointerup', rememberLevelCaret);
    levelInput.addEventListener('blur', () => {
      const caret = levelInput.selectionStart ?? 0;
      levelCaretIntent = { id: person.id, caret, side: levelStepSide(levelInput.value, caret) };
      syncLevelButtons();
    });
    if (app.levelSelection) document.removeEventListener('selectionchange', app.levelSelection);
    app.levelSelection = () => rememberLevelCaret();
    document.addEventListener('selectionchange', app.levelSelection);
    levelInput.addEventListener('change', () => {
      const parsed = parseLevel(levelInput.value);
      // v298: vaciar el nivel propio vuelve al de la ficha.
      if (parsed.ok && parsed.level == null && levelPrivate && person.ownLevel === true) {
        saveLevel(null);
        return;
      }
      // v319: vaciar el nivel de la ficha lo deja «sin especificar».
      if (parsed.ok && parsed.level == null && !levelPrivate) {
        levelInput.value = '';
        syncLevelButtons();
        if (level != null) saveLevel(null);
        return;
      }
      if (!parsed.ok || parsed.level == null) {
        levelInput.value = level == null ? '' : formatLevel(level);
        if (!parsed.ok) toast(parsed.error);
        syncLevelButtons();
        return;
      }
      const formatted = formatLevel(parsed.level);
      const caret = levelCaret();
      const kept = levelCaretAfterStep(levelInput.value, caret, formatted);
      levelInput.value = formatted;
      levelCaretIntent = { id: person.id, caret: kept, side: levelStepSide(formatted, kept) };
      try { levelInput.setSelectionRange(kept, kept); } catch { /* sigue el lado elegido */ }
      syncLevelButtons();
      if (storedLevel(level) === parsed.level) return;
      saveLevel(parsed.level);
    });
    for (const id of ['level-down', 'level-up']) {
      const btn = $('#' + id);
      if (!btn) continue;
      btn.addEventListener('pointerdown', rememberLevelCaret);
      btn.addEventListener('keydown', rememberLevelCaret);
    }
  }
  syncLevelButtons();
  $('#level-down').onclick = () => nudgeLevel(-1);
  $('#level-up').onclick = () => nudgeLevel(1);
  $('#positions').onclick = (e) => {
    if (!own) return;
    const btn = e.target.closest('[data-pos]');
    if (!btn) return;
    const pos = btn.dataset.pos;
    const next = new Set(person.positions || []);
    if (next.has(pos)) next.delete(pos); else next.add(pos);
    saveProfile(person.id, { positions: POSITIONS.filter((item) => next.has(item)) });
  };
  bindPartidos(person);
  bindFriends(person);
}

/** v245: organizadores que suspendieron al jugador del link (vacío con sesión). */
function guestBlocked() {
  if (app.session?.user) return [];
  const list = app.guestBlocked || app.store?.guestBlockedUids?.();
  return Array.isArray(list) ? list : [];
}

function linkOrganizer() {
  const token = route().share || '';
  if (!token) return null;
  return app.store?.shareOrganizer?.(token) || null;
}

/**
 * v249: el saludo de Autoservicio usa la agenda del organizador que compartió
 * ESTE link: primera palabra de su apodo; sin apodo, primera palabra de su nombre.
 * Si ese organizador no le puso nombre propio (o el link no tiene organizador),
 * el de la ficha, como antes.
 */
function signupGreetingName(person) {
  const org = linkOrganizer();
  const seen = org?.uid ? rosterSeenBy(person, { uid: org.uid, name: org.name || '' }) : person;
  return givenName(seen) || seen?.name || person?.name || '';
}

function renderPlayerSignup(person) {
  // v245: el link es de un organizador que lo suspendió: «NO TENÉS ACCESO».
  if (guestLinkBlocked(linkOrganizer(), guestBlocked())) {
    showAnonymousDenial();
    return;
  }
  // v261: si el token falló, el aviso va antes de «Cargando…» (guestReady puede seguir en falso).
  // Con sesión no aplica: el organizador no espera el token del link.
  if (!app.session?.user) {
    const linkState = guestLinkSignupState({
      token: route().share || '',
      organizer: linkOrganizer(),
      shareError: app.guestShareError,
    });
    if (linkState === 'error') { showGuestShareError(); return; }
    if (linkState === 'loading') { showGuestLoading(); return; }
    if (app.guestReady === false) { showGuestLoading(); return; }
    if (app.guestAccessError) { showGuestAccessError(); return; }
  }
  document.documentElement.classList.add('anon-lock');
  app.store?.watchConfirmSeen?.(person.id);
  const list = selfSignupSection(person);
  const title = organizerMatchesTitle(linkOrganizer()?.name);
  const sgFocus = sgFocusedField();
  const painted = replaceView(`
    <article id="player-signup">
      <header class="player-top">
        <img src="icons/icon-192.png?v=${esc(APP_VERSION)}" alt="" width="40" height="40">
        <h1 id="player-signup-name">Hola, ${esc(signupGreetingName(person))}</h1>
      </header>
      ${title ? `<h2 id="player-signup-of">${esc(title)}</h2>` : ''}
      ${app.guestMatchError ? `<p class="self-error" role="alert">${esc(app.guestMatchError)}</p>` : ''}
      ${!app.guestMatchError && app.guestHiddenError ? '<p class="self-error" role="alert" id="self-hidden-error">No se pudieron cargar algunos partidos. Probá de nuevo en un rato.</p>' : ''}
      ${confirmNoticesHtml(person)}
      ${list || '<p class="empty-wait" id="self-empty">No hay partidos próximos.</p>'}
      ${playerPushHtml(person)}
    </article>`);
  if (painted !== false) {
    bindSelfSignup(person);
    bindSelfGuests(person);
    bindConfirmNotices(person);
    bindPlayerPush(person);
    sgRestoreFocus(sgFocus);
  }
}

function confirmNoticesHtml(person) {
  const rows = unseenConfirmations({
    players: app.players,
    matches: app.matches,
    rosterId: person.id,
    seenIds: app.confirmSeen || [],
  });
  const fail = app.noticeError ? `<p class="self-error" role="alert">${esc(app.noticeError)}</p>` : '';
  if (!rows.length) return fail;
  const items = rows.map(({ player, match }) => `<p class="confirm-notice" role="status"><span>${esc(confirmBannerText({ date: match.date, time: match.time, place: placeOf(match) }))}</span><button type="button" data-notice-dismiss="${esc(player.id)}" aria-label="Cerrar aviso">×</button></p>`).join('');
  return `<div class="confirm-notices" id="confirm-notices">${items}${fail}</div>`;
}

function bindConfirmNotices(person) {
  const box = $('#confirm-notices');
  if (!box) return;
  box.onclick = (event) => {
    const btn = event.target.closest('[data-notice-dismiss]');
    if (!btn) return;
    const id = btn.dataset.noticeDismiss;
    app.noticeError = '';
    app.confirmSeen = [...new Set([...(app.confirmSeen || []), id])];
    renderPlayerSignup(person);
    app.store.markConfirmSeen(id, person.id).catch((error) => {
      app.confirmSeen = (app.confirmSeen || []).filter((item) => item !== id);
      app.noticeError = writeFailureFor(writeFailureText(error), isAdminUser());
      renderPlayerSignup(person);
    });
  };
}

// v293: la anotación pendiente del enlace de otro organizador la decide el dueño del enlace.
function foreignPendingText(player) {
  const first = organizerFirstName(player?.signedUpWithName || player?.addedBy || '');
  return `Se anotó con el enlace de ${first || 'otro organizador'}: lo confirma o rechaza esa persona.`;
}

// v296 (CDA-43): «Activar notificaciones», debajo de la lista. Tildado: avisos de partidos nuevos del
// organizador de este link y de «te confirmaron». Destildado: ningún aviso.
function playerNotifyState(person) {
  return readNotifyState(localStorage, person?.id);
}
function playerPushHtml(person) {
  // v296: en /prueba/ se ve el casillero aunque no haya clave VAPID (ahí el aviso no llega).
  if (!playerPushAvailable() && !isTrialPage()) return '';
  const hint = iosPushHint();
  const denied = playerPushDeniedNotice();
  const trial = isTrialPage() && !playerPushAvailable();
  const trialHint = trial ? 'En esta copia de prueba el aviso no llega al celular.' : '';
  const on = notifyChecked(playerNotifyState(person), linkOrganizer()?.uid || '') && !denied;
  return `<div class="player-push"><label class="checkline" id="player-notify-line"><input type="checkbox" id="player-notify"${on ? ' checked' : ''}><span>Activar notificaciones</span></label>${hint ? `<p class="player-push-hint" id="player-push-ios">${esc(hint)}</p>` : ''}${trialHint ? `<p class="player-push-hint" id="player-push-trial">${esc(trialHint)}</p>` : ''}<p class="player-push-hint" id="player-push-msg"${denied ? '' : ' hidden'}>${denied ? esc(denied) : ''}</p></div>`;
}

function bindPlayerPush(person) {
  const box = $('#player-notify');
  if (!box) return;
  box.onchange = async () => {
    const want = box.checked === true;
    const msg = $('#player-push-msg');
    const before = playerNotifyState(person);
    const orgUid = linkOrganizer()?.uid || '';
    box.disabled = true;
    try {
      if (!want) {
        const next = nextNotifyState(before, { on: false });
        writeNotifyState(localStorage, person.id, next);
        if (next.token) await app.store.savePlayerPushToken(person.id, next.token, next);
        if (msg) msg.hidden = true;
        return;
      }
      const next = nextNotifyState(before, { on: true, orgUid, path: location.hash });
      if (!playerPushAvailable()) {
        writeNotifyState(localStorage, person.id, next);
        if (msg) { msg.hidden = false; msg.textContent = 'En esta copia de prueba el aviso no llega al celular.'; }
        return;
      }
      const result = await registerPlayerPush(app.store, person.id, next);
      if (result.ok) {
        writeNotifyState(localStorage, person.id, { ...next, token: result.token || next.token });
        if (msg) msg.hidden = true;
        return;
      }
      box.checked = false;
      if (!msg) return;
      msg.hidden = false;
      msg.textContent = result.reason === 'denied' ? (playerPushDeniedNotice('denied') || 'El navegador no deja mostrar avisos.') : 'No se pudieron activar las notificaciones.';
    } catch (error) {
      box.checked = !want;
      if (!msg) return;
      msg.hidden = false;
      msg.textContent = writeFailureFor(writeFailureText(error), isAdminUser());
    } finally {
      box.disabled = false;
    }
  };
}

const SELF_CAL = '<svg class="self-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>';
const SELF_CLOCK = '<svg class="self-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 8v5l3 2"/></svg>';
const SELF_PIN = '<svg class="self-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s7-7.2 7-11a7 7 0 1 0-14 0c0 3.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.2"/></svg>';
const SELF_CHECK = '<svg class="self-check" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12.5 11 15.5 16.5 9"/></svg>';

/** v298: estados de pago que ve el jugador (Ajustes › Autoservicio). Hasta leerlos, los de siempre (solo «Pagado»). */
function selfPayShow() {
  if (app.selfPayShow) return app.selfPayShow;
  if (!app.selfPayLoading && app.store?.loadSelfPayShow) {
    app.selfPayLoading = true;
    Promise.resolve(app.store.loadSelfPayShow()).then((show) => {
      app.selfPayShow = selfPayShowFrom(show);
      if (SELF_PAY_KEYS.some((key) => app.selfPayShow[key] !== SELF_PAY_DEFAULTS[key])) render();
    }).catch(() => {}).finally(() => { app.selfPayLoading = false; });
  }
  return SELF_PAY_DEFAULTS;
}

function selfSignupSection(person) {
  const token = route().share || '';
  const organizer = token ? (app.store?.shareOrganizer?.(token) || null) : null;
  const rows = selfSignupRows({
    person,
    matches: guestMatchesAllowed(app.matches, guestBlocked()),
    players: app.players,
    now: Date.now(),
    organizerUid: organizer?.uid || '',
    organizerName: organizer?.name || (!token && app.session?.user?.name) || '',
    scoped: !!token,
  });
  if (!rows.length) return '<ul class="slots" id="self-list"></ul>';
  const items = rows.map(({ match, player, action, note, status, lock }) => {
    // v298: en «Confirmado (por X)» solo el nombre va en el color del organizador (si esta sesión conoce los colores).
    const byName = status === 'confirmed' ? (/^Confirmado \(por (.+)\)$/.exec(note || '') || [])[1] : '';
    const statusHtml = note ? `<p class="self-status ${esc(status || '')}">${byName && app.session?.user ? orgTextHtml(note, [{ name: byName }]) : esc(note)}</p>` : '';
    // v296 (CDA-42): debajo de «Confirmado», el estado del pago. Solo texto de color.
    const payHtml = status === 'confirmed' && player
      ? selfPayLines(player, match, selfPayShow()).map((line) => `<p class="self-pay ${esc(line.cls)}">${esc(line.text)}</p>`).join('')
      : '';
    const fail = app.selfSignupError?.matchId === match.id ? app.selfSignupError.text : '';
    const failHtml = fail ? `<p class="self-error" role="alert">${esc(fail)}</p>` : '';
    const lockHtml = lock ? `<p class="self-note">${esc(lock)}</p>` : '';
    let control = '';
    if (action === 'join') control = `<button type="button" class="btn primary self-btn" data-self="join" data-match="${esc(match.id)}">Anotarme</button>`;
    else if (action === 'wait') control = `<button type="button" class="btn primary self-btn" data-self="wait" data-match="${esc(match.id)}">Anotarme en lista de espera</button>`;
    else if (action === 'cancel') control = `<button type="button" class="btn self-btn" data-self="cancel" data-match="${esc(match.id)}" data-player="${esc(player?.id || '')}">${status === 'confirmed' ? 'Bajarme' : 'Cancelar'}</button>`;
    else if (action === 'blocked') control = '';
    else if (action === 'locked') {
      const phone = organizerDropPhone(match);
      control = phone
        ? `<a class="btn self-wa" href="${esc(waHref(phone))}" target="_blank" rel="noopener">WhatsApp</a>`
        : '';
    }
    // v335: tarjeta del Autoservicio (opción A). Invitados desde v334.
    const sg = sgCard(person, { match, player, action, status, note }, organizer);
    const keepStatus = sg ? sg.keepStatus : true;
    const keepControl = sg ? sg.keepControl : true;
    const joining = action === 'join' || action === 'wait';
    const topControl = joining ? (sg?.control || control) : '';
    const sideControl = !joining && keepControl ? control : '';
    const statusRow = keepStatus && (statusHtml || sideControl)
      ? `<div class="self-st-row">${statusHtml}${sideControl ? `<div class="self-actions">${sideControl}</div>` : ''}</div>`
      : '';
    return `<li class="self-card self-row sg-card${status === 'confirmed' ? ' is-in' : ''}" data-match="${esc(match.id)}">
      <div class="self-top">
        <div class="self-main">
          <p class="self-when">${status === 'confirmed' ? SELF_CHECK : ''}<span class="self-bit">${SELF_CAL}<span>${esc(capitalize(labelDate(match.date)))}</span></span><span class="self-bit">${SELF_CLOCK}<span>${esc(match.time || '--:--')}</span></span>${match.toConfirm === true && !match.cancelled ? '<span class="badge to-confirm self-to-confirm">Partido a confirmar</span>' : ''}</p>
          <p class="self-place"><span class="self-bit">${SELF_PIN}<span>${esc(placeOf(match))}</span></span></p>
        </div>
        ${topControl ? `<div class="self-actions self-join">${topControl}</div>` : ''}
      </div>
      ${statusRow}
      ${keepStatus ? payHtml : ''}
      ${failHtml}
      ${lockHtml}
      ${sg ? sg.html : ''}
    </li>`;
  }).join('');
  return `<ul class="slots" id="self-list">${items}</ul>`;
}

function organizerDropPhone(match) {
  const uid = String(match?.createdByUid || '').trim();
  const name = foldText(match?.createdBy || '');
  if (!uid && !name) return '';
  const hit = app.roster.find((person) => {
    const phone = String(person?.phone || '').trim();
    if (!phone) return false;
    const sameName = name && foldText(person.name) === name;
    if (uid && person.createdByUid === uid && sameName) return true;
    if (uid && Array.isArray(person.holders) && person.holders.includes(uid) && sameName) return true;
    return !uid && sameName;
  });
  return hit?.phone || '';
}

function selfSignupFailureText(kind, error) {
  const code = String(error?.code || '');
  if (code === 'rate-limit' || code === 'too-late' || code === 'no-roster' || code === 'already-in-match' || code === 'suspended' || code === 'match-full' || code === 'guest-cannot-invite' || code === 'no-organizer' || code === 'match-not-open' || code === 'roster-not-of-organizer' || code === 'overlap' || code === 'guest-limit' || code === 'guest-brake' || code === 'host-pending' || code === 'guest-name' || code === 'no-guests' || code === 'guest-gone' || code === 'no-link') {
    return String(error?.message || 'No se pudo guardar');
  }
  // v293: las reglas negaron el alta (no se sabía de antemano). Texto claro, no el genérico.
  if (code === 'permission-denied' && kind !== 'cancel') return SIGNUP_DENIED_TEXT;
  const verb = kind === 'wait'
    ? 'No se pudo anotar en la lista de espera'
    : (kind === 'cancel' ? 'No se pudo anular' : 'No se pudo anotar');
  return writeFailureFor(writeFailureText(error), isAdminUser()).replace('No se pudo guardar', verb);
}

let selfSignupBusy = false;
function bindSelfSignup(person) {
  const list = $('#self-list');
  if (!list) return;
  list.onclick = async (event) => {
    const btn = event.target.closest('[data-self]');
    if (!btn || !person || selfSignupBusy) return;
    const match = matchById(btn.dataset.match);
    if (!match) return;
    const kind = btn.dataset.self;
    selfSignupBusy = true;
    app.selfSignupError = null;
    const job = kind === 'cancel'
      ? app.store.selfCancel(btn.dataset.player)
      : app.store.selfJoin(match, person, { waiting: kind === 'wait', organizer: route().share ? (app.store?.shareOrganizer?.(route().share) || null) : null });
    try {
      await job;
      app.selfSignupError = null;
    } catch (e) {
      const code = String(e?.code || '');
      if (!['rate-limit', 'too-late', 'no-roster', 'already-in-match', 'suspended', 'match-full', 'guest-cannot-invite', 'no-organizer', 'match-not-open', 'roster-not-of-organizer'].includes(code)) {
        console.error(code || 'sin-codigo', e);
      }
      if (code === 'guest-gone' || code === 'permission-denied') sgLoadedFor = '';
      app.selfSignupError = { matchId: match.id, text: selfSignupFailureText(kind, e) };
      renderPlayerSignup(person);
    } finally {
      selfSignupBusy = false;
    }
  };
}

function myPendingSignups() {
  return pendingSelfSignups({ players: app.players, matches: knownMatches(), uid: actor().uid, admin: app.role === 'admin' });
}

/** v301: avisos de «se anotó en la lista de espera» que este organizador ya descartó (por fila, en este dispositivo). */
const waitDismissKey = (uid) => `f7c-wait-dismissed:${uid || ''}`;
const waitDismissId = (player) => `${player.id}:${player.createdAt || 0}`;
function dismissedWaits() {
  try { return new Set(JSON.parse(localStorage.getItem(waitDismissKey(actor().uid)) || '[]')); }
  catch { return new Set(); }
}
function dismissWait(player) {
  const set = dismissedWaits();
  set.add(waitDismissId(player));
  try { localStorage.setItem(waitDismissKey(actor().uid), JSON.stringify([...set].slice(-300))); }
  catch { /* modo privado: el aviso vuelve la próxima vez */ }
}
function myWaitingNotices() {
  const gone = dismissedWaits();
  return pendingSelfSignups({ players: app.players, matches: knownMatches(), uid: actor().uid, admin: app.role === 'admin', waiting: true })
    .filter(({ player, match }) => !matchAlreadyPlayed(match) && !gone.has(waitDismissId(player)));
}
function pendingWaitRowHtml({ player, match }) {
  const when = `${capitalize(labelDate(match.date))} ${match.time || '--:--'}`;
  return `<li class="pending-row pending-wait-row" data-player="${esc(player.id)}">
      <div class="pending-main">
        <p class="pending-name${suspendedClass(player)}">${suspendedName(player, shownName(player))} se anotó en la lista de espera</p>
        <p class="pending-when">${esc(when)}${match.toConfirm === true && !match.cancelled ? '<span class="badge to-confirm">A confirmar</span>' : ''}</p>
        <p class="pending-place"><span class="self-bit">${SELF_PIN}<span>${esc(placeOf(match))}</span></span></p>
      </div>
    </li>`;
}

/** v334: separa los pedidos con invitados del Autoservicio. */
function sgSplitPending(rows, waiting) {
  const all = app.players || [];
  const groups = [];
  const plain = [];
  const used = new Set();
  for (const row of rows) {
    const p = row.player;
    if (used.has(p.id)) continue;
    if (p.selfGuest === true && p.invitedBy) {
      const host = all.find((h) => h.id === p.invitedBy && h.matchId === p.matchId) || null;
      const guests = rows.filter((r) => r.player.selfGuest === true && r.player.invitedBy === p.invitedBy && r.player.matchId === p.matchId).map((r) => r.player).sort((a, b) => (Number(a.guestSlot) || 0) - (Number(b.guestSlot) || 0));
      guests.forEach((g) => used.add(g.id));
      const hostPending = host && rows.some((r) => r.player.id === host.id);
      if (hostPending) used.add(host.id);
      groups.push({ host, hostRow: hostPending ? host : null, guests, match: row.match, later: !hostPending, waiting });
      continue;
    }
    const guests = rows.filter((r) => r.player.selfGuest === true && r.player.invitedBy === p.id && r.player.matchId === p.matchId).map((r) => r.player).sort((a, b) => (Number(a.guestSlot) || 0) - (Number(b.guestSlot) || 0));
    if (guests.length) {
      used.add(p.id);
      guests.forEach((g) => used.add(g.id));
      groups.push({ host: p, hostRow: p, guests, match: row.match, later: false, waiting });
      continue;
    }
    plain.push(row);
  }
  return { groups, plain };
}
function sgGroupNoticeHtml(g) {
  const hostName = shownName(g.host || { name: g.guests[0]?.invitedByName || '' });
  const kind = g.waiting ? 'waiting' : (g.later ? 'later' : 'group');
  const text = groupNoticeText({ hostName, guests: g.guests, kind });
  const when = `${capitalize(labelDate(g.match.date))} ${g.match.time || '--:--'}`;
  const dups = alreadyInMatchNames(g.guests, app.players, g.match.id);
  const dupHtml = dups.map((n) => `<p class="pending-dup">${esc(n)} ya está anotado</p>`).join('');
  let actions = '';
  if (!g.waiting) {
    const ids = [...(g.hostRow ? [g.hostRow.id] : []), ...g.guests.map((x) => x.id)];
    const free = freeSpotsForGroup(g.match, app.players, [...(g.hostRow ? [g.hostRow] : []), ...g.guests]);
    const need = ids.length;
    const attr = `data-sg-ids="${esc(ids.join(','))}" data-sg-host="${esc(g.host?.id || '')}"`;
    if (free < need) {
      actions = `<p class="capacity">Son ${need} y ${free === 1 ? 'queda 1 lugar' : `quedan ${free} lugares`}</p><div class="stack"><button type="button" class="btn primary block" data-sg-wait ${attr}>Pasar a todos a la lista de espera</button><button type="button" class="btn danger block" data-sg-reject ${attr}>Rechazar a todos</button></div>`;
    } else {
      const one = g.later && g.guests.length === 1;
      actions = `<div class="stack"><button type="button" class="btn primary block" data-sg-accept ${attr}>${one ? 'Aceptar' : 'Aceptar a todos'}</button><button type="button" class="btn danger block" data-sg-reject ${attr}>${one ? 'Rechazar' : 'Rechazar a todos'}</button></div>`;
    }
  }
  return `<li class="pending-row pending-group${g.waiting ? ' pending-wait-row' : ''}" data-player="${esc(g.host?.id || g.guests[0]?.id || '')}">
      <div class="pending-main">
        <p class="pending-name">${esc(text)}</p>
        <p class="pending-when">${esc(when)}${g.match.toConfirm === true && !g.match.cancelled ? '<span class="badge to-confirm">A confirmar</span>' : ''}</p>
        <p class="pending-place"><span class="self-bit">${SELF_PIN}<span>${esc(placeOf(g.match))}</span></span></p>
        ${dupHtml}
        ${actions}
      </div>
    </li>`;
}
/* ---------- v336: avisos de baja del Autoservicio ---------- */
const dropNoticeCleaned = new Set();
function myDropNotices() {
  const uid = actor().uid;
  if (!uid || !app.session?.user) return [];
  const byId = new Map(knownMatches().map((m) => [m.id, m]));
  const out = [];
  for (const n of app.dropNotices || []) {
    if (n.organizerUid !== uid) continue;
    const match = byId.get(n.matchId);
    if (matchAlreadyPlayed(match || n) || match?.cancelled === true) {
      if (!dropNoticeCleaned.has(n.id) && app.store?.dismissDropNotice) {
        dropNoticeCleaned.add(n.id);
        setTimeout(() => Promise.resolve(app.store.dismissDropNotice(n.id)).catch(() => {}), 0);
      }
      continue;
    }
    if (!match) continue;
    if (n.pending === true && !waitingOf(match.id).length) continue;
    out.push({ n, match });
  }
  return out.sort((a, b) => (b.n.createdAt || 0) - (a.n.createdAt || 0));
}
function dropNoticeNext(match) {
  return firstEligibleWaiting({ match, waiting: waitingOf(match.id), players: app.players, matches: knownMatches(), roster: app.roster });
}
function dropNoticeHtml({ n, match }) {
  const when = `${capitalize(labelDate(match.date))} ${match.time || '--:--'}`;
  const next = dropNoticeNext(match);
  const free = playersOf(match.id).length < capOf(match);
  const nextName = next ? shownName(next) : '';
  const wait = next ? `<p class="drop-next">Primero en espera: ${esc(nextName)}</p>${free && canAdd(match, actor().uid) ? `<button type="button" class="btn primary block drop-up" data-drop-promote="${esc(next.id)}" data-match="${esc(match.id)}">Subir a ${esc(nextName)}</button>` : ''}` : '';
  return `<li class="pending-row drop-row" data-drop="${esc(n.id)}">
      <div class="pending-main">
        <p class="pending-name">${esc(dropNoticeText(n))}</p>
        <p class="pending-when">${esc(when)}</p>
        <p class="pending-place"><span class="self-bit">${SELF_PIN}<span>${esc(placeOf(match))}</span></span></p>
        ${wait}
      </div>
      <button type="button" class="drop-x" data-drop-dismiss="${esc(n.id)}" aria-label="Cerrar este aviso" title="Cerrar este aviso">×</button>
    </li>`;
}
let dropPromoting = false;
async function promoteFromDropNotice(playerId, matchId) {
  if (dropPromoting) return;
  const m = matchById(matchId);
  const p = app.players.find((x) => x.id === playerId);
  if (!m || !p || p.waiting !== true || p.matchId !== matchId) return;
  const block = addBlockSelf(m);
  if (block) { toast(block); return; }
  dropPromoting = true;
  try { await promoteToMatch(m, p, false); } finally { dropPromoting = false; }
}

function pendingSignupBlock() {
  const splitP = sgSplitPending(myPendingSignups(), false);
  const splitW = sgSplitPending(myWaitingNotices(), true);
  const rows = splitP.plain;
  const waits = splitW.plain;
  const groupHtml = [...splitP.groups, ...splitW.groups].map(sgGroupNoticeHtml).join('');
  const dropHtml = myDropNotices().map(dropNoticeHtml).join('');
  if (!rows.length && !waits.length && !groupHtml && !dropHtml) return '';
  const waitItems = waits.map(pendingWaitRowHtml).join('');
  const items = rows.map(({ player, match }) => {
    const when = `${capitalize(labelDate(match.date))} ${match.time || '--:--'}`;
    return `<li class="pending-row" data-player="${esc(player.id)}">
      <div class="pending-main">
        <p class="pending-name${suspendedClass(player)}">${suspendedName(player, shownName(player))}</p>
        <p class="pending-when">${esc(when)}${match.toConfirm === true && !match.cancelled ? '<span class="badge to-confirm">A confirmar</span>' : ''}</p>
        <p class="pending-place"><span class="self-bit">${SELF_PIN}<span>${esc(placeOf(match))}</span></span></p>
      </div>
      <div class="pending-actions">
        <button type="button" class="pending-icon" data-accept="${esc(player.id)}" aria-label="Aceptar" title="Aceptar">✅</button>
        <button type="button" class="pending-icon" data-reject="${esc(player.id)}" aria-label="Rechazar" title="Rechazar">❌</button>
      </div>
    </li>`;
  }).join('');
  // v331: el aviso marrón se llama «Autoservicio» y, si hay avisos de lista de espera, lleva la × común
  // arriba a la derecha (igual que el aviso de recordatorios). La × descarta esos avisos de espera.
  const waitClose = waits.length || splitW.groups.length
    ? `<button type="button" class="remind-x pending-x" data-dismiss-waits aria-label="Cerrar este aviso" title="Cerrar este aviso">×</button>`
    : '';
  return `<section id="jugadores-a-confirmar" class="pending-card${waits.length || splitW.groups.length ? ' has-close' : ''}" tabindex="-1">
    ${waitClose}
    <h2 class="section">Autoservicio</h2>
    <ul id="pending-signups">${groupHtml}${items}${waitItems}${dropHtml}</ul>
  </section>`;
}

let pushArmStarted = false;
function armOrganizerPush() {
  if (pushArmStarted || !notifyEnabled()) return;
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  pushArmStarted = true;
  registerOrganizerPush(app.store).catch(() => { pushArmStarted = false; });
}

function signupDraft(person) {
  if (!app.signupDraft || app.signupDraft.rosterId !== person.id) {
    app.signupDraft = { rosterId: person.id, ids: new Set(), tentative: false };
  }
  return app.signupDraft;
}

function signupRows(person) {
  const draft = signupDraft(person);
  const uid = actor().uid;
  const upcoming = upcomingMatches(app.matches).filter((match) => {
    const state = matchSignupState({ ...rosterIdentity(person), match, players: app.players });
    return state.existing || canAdd(match, uid);
  });
  const rows = upcoming.map((match) => {
    const state = matchSignupState({ ...rosterIdentity(person), match, players: app.players });
    return { id: match.id, match, state, existing: state.existing };
  });
  const keep = new Set(keptSignupIds(draft.ids, rows));
  for (const id of [...draft.ids]) if (!keep.has(id)) draft.ids.delete(id);
  return rows;
}

function partidosSection(person) {
  const draft = signupDraft(person);
  const base = signupRows(person);
  // v300: a la misma fecha y hora no se anota en dos partidos.
  const { locked: sameTime, drop: sameTimeDrop } = sameTimeLocks(base, draft.ids);
  for (const id of sameTimeDrop) draft.ids.delete(id);
  const rows = base.map(({ match, state }) => {
    const when = `${capitalize(labelDate(match.date))} · ${match.time || '--:--'} hs`;
    const blocked = playerBlockedOn(match, person);
    const why = blocked ? blockedByText(match, person) : '';
    if (blocked && !state.existing) draft.ids.delete(match.id);
    const picked = !state.existing && !blocked && draft.ids.has(match.id);
    const timeLock = !state.existing && !blocked && sameTime.has(match.id);
    const locked = state.existing ? 'checked disabled' : ((blocked || timeLock) ? 'disabled' : (picked ? 'checked' : ''));
    const court = courtMark(match);
    const cover = why ? `<button type="button" class="signup-block" data-blocked="${esc(why)}" aria-label="${esc(why)}"></button>` : '';
    const player = state.playerId ? app.players.find((item) => item.id === state.playerId) : null;
    const hold = state.tentative === true;
    const chip = hold ? `tag hold` : 'tag';
    const actions = hold
      ? holdButtons(player)
      : (state.existing && state.playerId
        ? `<button type="button" class="btn" data-signup-remove="${esc(state.playerId)}">Quitar</button>`
        : '');
    return `<li class="slot signup-row" data-match="${esc(match.id)}">
      <label class="signup-check"><input type="checkbox" data-signup="${esc(match.id)}" ${locked} aria-label="${esc(when)}">${cover}</label>
      <button type="button" class="who" data-open-match="${esc(match.id)}">
        <div class="name">${esc(capitalize(labelDate(match.date)))}${match.toConfirm === true && !match.cancelled ? '<span class="badge to-confirm">A confirmar</span>' : ''}</div>
        <div class="sub"><span>${esc(match.time || '--:--')} hs</span>${court ? `<span class="signup-court">${esc(court)}</span>` : ''}<span class="${chip}">${esc(state.label)}</span></div>
        <div class="signup-lock hint" data-lock${timeLock ? '' : ' hidden'}>${esc(SAME_TIME_TEXT)}</div>
      </button>
      ${actions}
    </li>`;
  });
  const empty = rows.length ? '' : '<p class="empty-wait" id="signup-empty">No hay partidos próximos.</p>';
  return `<section class="profile-block" id="partidos">
    <h2>Próximos partidos:</h2>
    ${activeSuspensions(app.suspensions, person.id).some((row) => row.ownerUid === actor().uid) ? `<p class="hint" id="signup-suspended">${esc(SUSPENDED_TEXT)}</p>` : ''}
    <ul class="slots" id="signup-list">${rows.join('')}</ul>
    ${empty}
    <label class="checkline"><input type="checkbox" id="signup-tentative" ${draft.tentative ? 'checked' : ''}> Anotar como pendiente de confirmación</label>
    <button type="button" class="btn primary block" id="btn-signup"${draft.ids.size ? '' : ' disabled'}>${esc(signupButtonLabel(draft.ids.size))}</button>
  </section>`;
}

function signupButtonLabel(count) {
  if (count === 1) return 'Anotar en 1 partido';
  return `Anotar en ${count} partidos`;
}

/* ---------- v344: sección Amigos en el perfil del jugador ---------- */
function friendsSection(person) {
  if (!actor().uid || !rosterHeldBy(person, actor())) return '';
  const mine = rosterForOrganizer(app.roster, actor());
  const byId = new Map(mine.map((p) => [p.id, p]));
  const ids = friendsOf(app.rosterFriends, person.id);
  const friends = ids.map((fid) => byId.get(fid)).filter(Boolean)
    .sort((a, b) => foldText(a.name).localeCompare(foldText(b.name), 'es') || String(a.id).localeCompare(String(b.id)));
  const rows = friends.map((f) => `<li class="friend-item">
    <button type="button" class="friend-who" data-open-friend="${esc(f.id)}">
      <span class="friend-item-name">${esc(f.name)}</span>
      <span class="friend-item-phone">${esc(f.phone ? displayFromWa(f.phone) : 'Sin número')}</span>
    </button>
    <button type="button" class="friend-del" data-remove-friend="${esc(f.id)}" aria-label="Quitar a ${esc(f.name)}">❌</button>
  </li>`).join('');
  return `<section class="profile-block friends-card" id="profile-friends">
    <h2>Amigos</h2>
    <p class="hint friends-note">Solo vos ves y modificás esta lista. Cada organizador tiene la suya.</p>
    ${rows ? `<ul class="friends-list">${rows}</ul>` : ''}
    <button type="button" class="btn primary block friends-add" id="btn-add-friends">Agregar amigos</button>
  </section>`;
}

function openAddFriendsSheet(person) {
  const mine = rosterForOrganizer(app.roster, actor());
  const existing = friendsOf(app.rosterFriends, person.id);
  const selected = new Set();
  const titleName = givenName(person) || person.name;
  const TICK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  openSheet(`
    <div class="friends-head">
      <h3>Agregar amigos a ${esc(titleName)}</h3>
      <button type="button" class="friends-close" id="friends-close" aria-label="Cerrar">×</button>
    </div>
    <div class="friends-searchbox">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>
      <input type="search" id="friends-search" autocomplete="off" placeholder="Buscar..." aria-label="Buscar contactos">
    </div>
    <p class="hint friends-slabel">Buscá por nombre o teléfono en tus contactos</p>
    <div class="friends-results" id="friends-results"></div>
    <div class="friends-foot">
      <button type="button" class="btn primary block" id="friends-save" disabled>Agregar</button>
      <button type="button" class="btn block" id="friends-cancel">Cancelar</button>
    </div>
  `);
  const input = $('#friends-search');
  const results = $('#friends-results');
  const saveBtn = $('#friends-save');
  const closeBtn = $('#friends-close');
  const cancelBtn = $('#friends-cancel');
  const paint = () => {
    const hits = searchFriendCandidates(mine, input?.value || '', { excludeId: person.id, existingIds: existing });
    if (!hits.length) {
      results.innerHTML = '<p class="hint">No hay contactos que coincidan.</p>';
    } else {
      results.innerHTML = hits.map(({ person: c, isFriend }) => {
        const phone = c.phone ? displayFromWa(c.phone) : 'Sin número';
        const sub = isFriend ? `${phone} · Ya es amigo` : phone;
        const on = !isFriend && selected.has(c.id);
        return `<button type="button" class="friend-opt${isFriend ? ' off' : (on ? ' sel' : '')}"${isFriend ? ' disabled' : ` data-pick-friend="${esc(c.id)}" aria-pressed="${on ? 'true' : 'false'}"`}>
          <span class="friend-tick">${on ? TICK_SVG : ''}</span>
          <span>
            <span class="friend-item-name">${esc(c.name)}</span>
            <span class="friend-item-phone">${esc(sub)}</span>
          </span>
        </button>`;
      }).join('');
    }
    saveBtn.disabled = selected.size === 0;
    saveBtn.textContent = selected.size ? `Agregar (${selected.size})` : 'Agregar';
  };
  paint();
  input?.addEventListener('input', paint);
  results?.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-pick-friend]');
    if (!btn) return;
    const fid = btn.dataset.pickFriend;
    if (selected.has(fid)) selected.delete(fid);
    else selected.add(fid);
    paint();
  });
  if (closeBtn) closeBtn.onclick = () => closeSheet();
  if (cancelBtn) cancelBtn.onclick = () => closeSheet();
  if (saveBtn) saveBtn.onclick = async () => {
    if (!selected.size) return;
    const ids = [...selected];
    closeSheet();
    await run(app.store.addFriends(person.id, ids), ids.length === 1 ? 'Amigo agregado' : 'Amigos agregados');
  };
}

function bindFriends(person) {
  const box = $('#profile-friends');
  if (!box) return;
  const mine = new Map(rosterForOrganizer(app.roster, actor()).map((p) => [p.id, p]));
  box.addEventListener('click', async (event) => {
    const openBtn = event.target.closest('[data-open-friend]');
    if (openBtn) {
      location.hash = '#/jugador/' + encodeURIComponent(openBtn.dataset.openFriend);
      return;
    }
    const delBtn = event.target.closest('[data-remove-friend]');
    if (delBtn) {
      const friend = mine.get(delBtn.dataset.removeFriend);
      if (!friend) return;
      const pShort = givenName(person) || person.name;
      const fShort = givenName(friend) || friend.name;
      const ok = await askConfirm(`¿Quitar a ${friend.name} de los amigos de ${person.name}? También se va a quitar a ${pShort} de los amigos de ${fShort}.`, { danger: true, okText: 'Quitar' });
      if (!ok) return;
      await run(app.store.removeFriend(person.id, friend.id), 'Amigo quitado');
    }
  });
  const addBtn = $('#btn-add-friends');
  if (addBtn) addBtn.onclick = () => openAddFriendsSheet(person);
}
function bindPartidos(person) {
  const list = $('#signup-list');
  const button = $('#btn-signup');
  const draft = signupDraft(person);
  if (!list || !button) return;
  const paint = () => {
    const n = draft.ids.size;
    button.disabled = n === 0;
    button.textContent = signupButtonLabel(n);
  };
  // v300: al tildar o destildar, los otros partidos a la misma hora se traban o se liberan.
  const paintLocks = () => {
    const base = signupRows(person);
    const { locked } = sameTimeLocks(base, draft.ids);
    for (const { match, state } of base) {
      const item = list.querySelector(`li[data-match="${CSS.escape(match.id)}"]`);
      const input = item?.querySelector('input[data-signup]');
      if (!input || state.existing || playerBlockedOn(match, person)) continue;
      const lock = locked.has(match.id);
      input.disabled = lock;
      input.checked = !lock && draft.ids.has(match.id);
      const note = item.querySelector('[data-lock]');
      if (note) note.hidden = !lock;
    }
  };
  list.addEventListener('change', (event) => {
    const input = event.target.closest('input[data-signup]');
    if (!input || input.disabled) return;
    if (input.checked) draft.ids.add(input.dataset.signup);
    else draft.ids.delete(input.dataset.signup);
    paintLocks();
    paint();
  });
  const tent = $('#signup-tentative');
  if (tent) tent.addEventListener('change', () => { draft.tentative = tent.checked; });
  list.addEventListener('click', async (event) => {
    const blockedBtn = event.target.closest('[data-blocked]');
    if (blockedBtn) {
      askNotice(blockedBtn.dataset.blocked);
      return;
    }
    const open = event.target.closest('[data-open-match]');
    if (open) {
      location.hash = `#/partido/${encodeURIComponent(open.dataset.openMatch)}`;
      return;
    }
    const accept = event.target.closest('[data-accept]');
    if (accept) {
      const player = app.players.find((item) => item.id === accept.dataset.accept);
      if (player) confirmPlayerPlace(player, 'Aceptado');
      return;
    }
    const reject = event.target.closest('[data-reject]');
    if (reject) {
      rejectPendingSpot(app.players.find((item) => item.id === reject.dataset.reject));
      return;
    }
    const remove = event.target.closest('[data-signup-remove]');
    if (!remove) return;
    const player = app.players.find((item) => item.id === remove.dataset.signupRemove);
    const match = player ? matchById(player.matchId) : null;
    if (!player || !match) return;
    if (!canAdd(match, actor().uid)) { toast('Este partido es de solo lectura.'); return; }
    removeMatchPlayer(match, player);
  });
  button.onclick = async () => {
    const chosen = [];
    for (const id of sameTimeLocks(signupRows(person), draft.ids).drop) draft.ids.delete(id);
    for (const id of [...draft.ids]) {
      const match = matchById(id);
      const stillUp = match && upcomingMatches(app.matches).some((item) => item.id === id);
      const state = match ? matchSignupState({ ...rosterIdentity(person), match, players: app.players }) : null;
      if (!match || !stillUp || !state || state.existing || playerBlockedOn(match, person)) {
        draft.ids.delete(id);
        continue;
      }
      chosen.push({ match, state });
    }
    paint();
    if (!chosen.length) return;
    // v287: mismo aviso que en Agregar jugador, también al anotar desde la ficha.
    const incomingName = cleanShortName(person.shortName) || person.name;
    const toAdd = [];
    for (const row of chosen) {
      const similar = similarListedNames(incomingName, matesOf(row.match.id), {
        nameOf: shownName,
        alsoNames: storedPlayerNames,
        exceptRosterId: person.id || '',
      });
      if (similar.length) {
        const ok = await askConfirm(similarPlayerAsk(incomingName, similar), { okText: 'Agregar igual', alert: true });
        if (!ok) continue;
      }
      toAdd.push(row);
    }
    if (!toAdd.length) return;
    const waits = toAdd.filter((row) => row.state.willWait);
    if (waits.length) {
      const which = waits.map((row) => `${labelDate(row.match.date)} ${row.match.time || ''} hs`).join(', ');
      if (!(await askConfirm(`En ${which} no hay lugar: va a quedar en la lista de espera. ¿Seguís?`))) return;
    }
    button.disabled = true;
    const tentative = draft.tentative;
    draft.tentative = false;
    const msg = waits.length === toAdd.length
      ? (toAdd.length === 1 ? `${person.name} quedó en la lista de espera` : `${person.name} quedó en la espera de ${toAdd.length} partidos`)
      : waits.length
        ? `${person.name} anotado · ${waits.length} en espera`
        : (toAdd.length === 1 ? `${person.name} anotado` : `${person.name} anotado en ${toAdd.length} partidos`);
    run((async () => {
      for (const row of toAdd) {
        const again = matchSignupState({ ...rosterIdentity(person), match: row.match, players: app.players });
        if (again.existing) { toast(duplicateText(app.players.find((item) => item.id === again.playerId), { ...rosterIdentity(person), rosterId: person.id }) || ALREADY_IN_MATCH); continue; }
        if (playerBlockedOn(row.match, person)) { askNotice(blockedByText(row.match, person) || SUSPENDED_TEXT); continue; }
        const blocked = addBlockSelf(row.match);
        if (blocked) { toast(blocked); continue; }
        try {
          const pid = await app.store.addPlayer(row.match, { name: person.name, shortName: person.shortName || '', phone: person.phone || '', rosterId: person.id, phoneKey: person.phoneKey || '', hasPhone: person.hasPhone === true, phoneShared: person.phoneShared === true }, app.who, {
            waiting: again.willWait,
            tentative: tentative && !again.willWait,
          });
          if (!again.willWait) await applyAutoCredit(pid);
        } catch (error) {
          if (error?.code === 'already-in-match') { toast(error.message || ALREADY_IN_MATCH); continue; }
          if (error?.code === 'overlap') { toast(error.message); continue; }
          throw error;
        }
      }
    })(), msg);
  };
  paint();
}

function openNoteForm(person, note, player) {
  const matches = [...app.matches].sort((a, b) => (b.startsAt ?? 0) - (a.startsAt ?? 0));
  const selected = note?.matchId || app.profileMatchId || matches[0]?.id || '';
  openSheet(`
    <form id="note-form" novalidate>
      <h3>${note ? 'Editar nota' : 'Nota de partido'}</h3>
      <label class="field"><span>Partido</span>
        <select name="match" required>${matches.map((m) => `<option value="${esc(m.id)}" ${m.id === selected ? 'selected' : ''}>${esc(capitalize(labelDate(m.date)))} · ${esc(m.time || '--:--')} hs</option>`).join('')}</select>
      </label>
      <label class="field"><span>Qué pasó</span><textarea name="text" maxlength="${MAX_NOTE_TEXT}" required placeholder="Ej: hizo un gol, llegó tarde">${esc(note?.text || '')}</textarea></label>
      <div class="field"><div class="err" id="note-err"></div></div>
      <div class="sheet-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary" type="submit">Guardar</button></div>
    </form>`);
  const form = $('#note-form');
  if (!matches.length) { $('#note-err').textContent = 'No hay partidos para asociar la nota.'; form.querySelector('[type=submit]').disabled = true; return; }
  form.onsubmit = (e) => {
    e.preventDefault();
    const match = matchById(form.match.value);
    const text = form.text.value.trim();
    if (!match) { $('#note-err').textContent = 'Elegí un partido.'; return; }
    if (!text) { $('#note-err').textContent = 'Escribí la nota.'; return; }
    const notes = [...((app.rosterNotes && app.rosterNotes[person.id]) || [])];
    if (note) {
      const i = notes.findIndex((n) => n.id === note.id);
      if (i >= 0) notes[i] = { ...notes[i], matchId: match.id, matchDate: match.date, matchTime: match.time || '', text, updatedAt: Date.now() };
    } else {
      if (notes.length >= MAX_NOTES) { $('#note-err').textContent = `Máximo ${MAX_NOTES} notas.`; return; }
      notes.push({ id: noteId(), matchId: match.id, matchDate: match.date, matchTime: match.time || '', text, createdAt: Date.now(), updatedAt: Date.now() });
    }
    closeSheet();
    saveProfile(person.id, { notes }, () => reopenPlayerMenu(player));
  };
}

function savePlayerNote(id, text, done) {
  Promise.resolve(app.store.setPlayerNote(id, text)).then(() => { if (done) done(); }).catch((error) => {
    if (isRosterDenied(error) || error?.code === 'permission-denied') showError('No se pudo guardar la nota. Probá de nuevo en un rato.');
    else toast(saveErrorText(error, 'No se pudo guardar: ' + (error?.code || error?.message || error)));
  });
}

function openPlayerNoteForm(person, player) {
  const current = (app.rosterPlayerNotes && app.rosterPlayerNotes[person.id]) || '';
  openSheet(`
    <form id="player-note-form" novalidate>
      <h3>${current ? 'Editar nota' : 'Nota del jugador'}</h3>
      <label class="field"><span>Nota</span><textarea name="text" maxlength="${MAX_NOTE_TEXT}" required placeholder="Ej: prefiere jugar de defensor">${esc(current)}</textarea></label>
      <div class="field"><div class="err" id="player-note-err"></div></div>
      <div class="sheet-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary" type="submit">Guardar</button></div>
    </form>`);
  const form = $('#player-note-form');
  form.onsubmit = (e) => {
    e.preventDefault();
    const text = form.text.value.trim();
    if (!text) { $('#player-note-err').textContent = 'Escribí la nota.'; return; }
    closeSheet();
    savePlayerNote(person.id, text, () => {
      if (player) reopenPlayerMenu(player);
    });
  };
}

async function linkedRosterId({ name, phone, rosterId, phoneKey: key, phoneShared, strictName = false }) {
  try { return await ensureRoster({ name, phone, rosterId, phoneKey: key || (phone ? phoneIdentity({ phone }) : ''), phoneShared, strictName }); }
  catch (error) {
    if (error?.code === 'roster-duplicate') return rosterByPhone(app.roster, phone)?.id || rosterByIdentity(app.roster, phoneIdentity({ phone }))?.id || rosterId || '';
    if (isRosterDenied(error)) showError(`${ROSTER_DENIED_WRITE} El partido igual quedó anotado.`);
    else console.error(error);
    return rosterId || '';
  }
}

function matesOf(matchId) {
  return app.players.filter((player) => player.matchId === matchId);
}

function guestsOf(matchId, hostId) {
  const mates = matesOf(matchId);
  const byId = new Map(mates.map((player) => [player.id, player]));
  return mates.filter((player) => rootInviterId(player, byId) === hostId);
}

function guestQtyHtml(value) {
  return `<div class="friend-qty">
    <span>Cuántos invitados</span>
    <div class="qty">
      <button type="button" class="btn" id="friend-minus" aria-label="Menos invitados">−</button>
      <input id="friend-count" inputmode="numeric" value="${value}" aria-label="Cantidad de invitados">
      <button type="button" class="btn" id="friend-plus" aria-label="Más invitados">+</button>
    </div>
  </div>`;
}

function bindGuestSuggest(field, hits, match, ctx = {}) {
  const paintHits = () => {
    const q = field.value.trim();
    const picked = app.roster.find((item) => item.id === field.dataset.rosterId);
    if (picked && foldText(picked.name) !== foldText(q)) delete field.dataset.rosterId;
    const linked = field.dataset.rosterId;
    const matches = q && !linked ? searchRoster(rosterForOrganizer(app.roster, actor()), q).slice(0, 8) : [];
    hits.hidden = matches.length === 0;
    const formPeople = ctx.formPeople?.() || [];
    const mates = match ? matesOf(match.id) : [];
    hits.innerHTML = matches.map((person) => {
      const taken = guestSuggestionTaken(person, { mates, formPeople });
      const detail = [cleanShortName(person.shortName), person.phone ? displayFromWa(person.phone) : phoneHidden(person) ? PRIVATE_WA_TEXT : 'Sin número'].filter(Boolean).join(' · ');
      return `<li><button type="button" class="roster-hit${taken ? ' taken' : ''}${fichaSuspended(person)}" data-pick="${esc(person.id)}"${taken ? ' disabled' : ''}><b>${fichaName(person, person.name)}</b><small>${esc(detail)}</small>${taken ? `<small class="taken">${esc(guestSuggestionTakenLabel(taken))}</small>` : ''}</button></li>`;
    }).join('');
  };
  field._paintGuestHits = paintHits;
  const choose = (id) => {
    const person = app.roster.find((item) => item.id === id);
    if (!person) return;
    field.value = person.name;
    field.dataset.rosterId = person.id;
    hits.hidden = true;
    hits.innerHTML = '';
    ctx.onChoose?.();
  };
  bindComposedSearch(field, paintHits);
  hits.addEventListener('pointerdown', (event) => {
    if (event.target.closest('[data-pick]')) event.preventDefault();
  });
  hits.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-pick]');
    if (!btn || btn.disabled) return;
    choose(btn.dataset.pick);
  });
}

function bindGuestQty({ min = 0, value = 0, taken = [], match = null, hostLabel = () => '', hostOfForm = null } = {}) {
  const input = $('#friend-count');
  const rows = $('#friend-rows');
  if (!input || !rows) return { refreshHint: () => {} };
  const fieldPerson = (field) => {
    if (!field) return null;
    const raw = String(field.value || '').trim().replace(/\s+/g, ' ');
    if (!raw && !field.dataset.rosterId) return null;
    const rosterId = field.dataset.rosterId || '';
    const person = rosterId ? (app.roster || []).find((item) => item.id === rosterId) : null;
    return { ...attachRosterGuest({ name: raw, guestAuto: false }, person), source: field };
  };
  const formPeople = (exceptField = null) => {
    const list = [...rows.querySelectorAll('input.friend-name')].map(fieldPerson).filter(Boolean);
    const host = hostOfForm?.();
    if (host && (String(host.name || '').trim() || host.rosterId || phoneIdentity(host))) {
      list.push({ ...host, source: 'host' });
    }
    return exceptField ? list.filter((item) => item.source !== exceptField) : list;
  };
  const refreshDupHints = () => {
    for (const field of rows.querySelectorAll('input.friend-name')) {
      const note = field.closest('.friend-row')?.querySelector('.friend-dup');
      if (!note) continue;
      const mine = fieldPerson(field);
      note.hidden = !(mine && guestFormConflict(formPeople(field), mine));
    }
    for (const field of rows.querySelectorAll('input.friend-name')) {
      if (typeof field._paintGuestHits === 'function') field._paintGuestHits();
    }
  };
  // v255: «Si dejás el nombre vacío: Invitado 1 (Nico M.), …» con el que invita.
  const refreshHint = () => {
    const count = rows.querySelectorAll('input.friend-name').length;
    const names = resolveFriendNames(Array.from({ length: count }, () => ''), taken, hostLabel());
    const hint = $('#friend-hint');
    if (hint) {
      hint.textContent = names.length
        ? `Si dejás el nombre vacío: ${joinNames(names.map((item) => item.name))}. Si ya está en Jugadores, elegilo de la lista.`
        : 'Sin invitados entra solo él.';
    }
    refreshDupHints();
  };
  const clamp = (n) => Math.min(20, Math.max(min, Number.isFinite(n) ? n : min));
  const paint = (n) => {
    const count = clamp(Math.floor(Number(n) || 0));
    const kept = [...rows.querySelectorAll('input.friend-name')].map((el) => ({
      value: el.value,
      rosterId: el.dataset.rosterId || '',
    }));
    input.value = String(count);
    rows.innerHTML = '';
    for (let i = 0; i < count; i++) {
      const row = document.createElement('div');
      row.className = 'friend-row';
      row.innerHTML = `<input class="friend-name" type="text" maxlength="60" autocomplete="off" autocapitalize="words" data-cap-words="1" placeholder="Nombre, si lo sabés" aria-label="Nombre del invitado ${i + 1}"><ul class="roster-hits friend-hits" hidden></ul><small class="taken friend-dup" hidden>${GUEST_FORM_DUP}</small>`;
      rows.appendChild(row);
      const field = row.querySelector('input');
      field.value = kept[i]?.value || '';
      if (kept[i]?.rosterId) field.dataset.rosterId = kept[i].rosterId;
      bindGuestSuggest(field, row.querySelector('.friend-hits'), match, {
        formPeople: () => formPeople(field),
        onChoose: refreshDupHints,
      });
      field.addEventListener('input', refreshDupHints);
    }
    refreshHint();
  };
  paint(value);
  $('#friend-plus').onclick = () => paint(Number(input.value) + 1);
  $('#friend-minus').onclick = () => paint(Number(input.value) - 1);
  input.addEventListener('change', () => paint(parseInt(input.value, 10)));
  return { refreshHint };
}

function friendNamesOf(matchId, hostId) {
  return guestsOf(matchId, hostId).map((player) => player.name);
}

function signupError(matchId, people) {
  const dup = firstDuplicate(matesOf(matchId), people);
  return dup ? duplicateText(dup.hit, dup.person) : '';
}

function focusField(el) {
  if (!el || el.disabled) return false;
  el.focus();
  return true;
}

/** El grupo entra junto: quien invita primero, después los amigos, en ese orden. */
async function addSignedPlayer(m, host, asWait, tentative, friendRows = [], opts = {}) {
  const { resolved = null, also = [] } = opts;
  if (!host?.id && playerBlockedOn(m, host)) return SUSPENDED_TEXT;
  const blocked = addBlock(m);
  if (blocked) { toast(blocked); return false; }
  const guestBlock = host?.id ? inviteBlock(matesOf(m.id), host.id) : '';
  if (guestBlock) { toast(guestBlock); return false; }
  const taken = host?.id ? friendNamesOf(m.id, host.id) : [];
  // v255: entre paréntesis, cómo ve al que invita quien los anota (apodo o Nombre).
  const hostLabel = opts.hostLabel ?? (host?.id ? shownName(host) : String(host?.name || ''));
  const friends = (resolved || guestsFromRows(friendRows, taken, hostLabel)).map((friend) => ({
    name: friend.name,
    guestAuto: friend.guestAuto === true,
    invitedBy: host?.id || (friend.guestAuto ? 'nuevo' : ''),
    invitedByName: host?.name || '',
    shortName: friend.shortName || '',
    phone: friend.phone || '',
    rosterId: friend.rosterId || '',
    phoneKey: friend.phoneKey || '',
    hasPhone: friend.hasPhone === true,
    phoneShared: friend.phoneShared === true,
  }));
  const people = host?.id
    ? friends
    : [{ name: host.name, phone: host.phone || '', phoneKey: host.phoneKey || '', rosterId: host.rosterId || '', hasPhone: host.hasPhone === true, phoneShared: host.phoneShared === true }, ...friends];
  if (!people.length) return false;
  const newHost = host?.id ? null : people[0];
  const formGuests = friends;
  const dup = guestGroupError(matesOf(m.id), formGuests, { newHost });
  if (dup) return dup;
  const signup = readSignup(document.querySelector('#player-form, #friend-form'));
  const overLimit = limitBlock(m, matesOf(m.id), signupOwner(signup), people.length, actor());
  if (overLimit) {
    toast(overLimit);
    return false;
  }
  const onWait = asWait === true || host?.waiting === true;
  const place = placeGroup({ mainCount: playersOf(m.id).length, capacity: capOf(m), count: people.length, forceWait: onWait });
  if (tentative && place.main < 1) {
    toast('No hay lugar libre para reservar.');
    return false;
  }
  const warning = friends.length && !onWait ? waitWarning(place.spots, place.wait) : '';
  if (warning && !(await askConfirm(warning))) return false;
  const known = host?.rosterId ? app.roster.find((person) => person.id === host.rosterId) : null;
  const share = host?.phoneShared === true || known?.phoneShared === true;
  const lead = host?.name || friends[0]?.name || '';
  const msg = host?.id
    ? (place.wait && place.main ? `Invitados de ${lead} anotados · ${place.wait} en espera` : place.main ? `Invitados de ${lead} anotados` : `Invitados de ${lead} en la lista de espera`)
    : (place.wait && place.main ? `${lead} anotado · ${place.wait} en espera` : place.main ? `${lead} anotado` : `${lead} quedó en la lista de espera`);
  closeSheet();
  run((async () => {
    if (opts.reveal === true) startReveal(m.id);
    let hostId = host?.id || '';
    let hostName = host?.name || '';
    let offset = 0;
    if (!host?.id) {
      const hostStep = `al anotar a ${host.name}`;
      const id = await saveStep(hostStep, '', () => saveStep('al guardar en Jugadores', 'roster', () => linkedRosterId({ name: host.name, phone: host.phone, rosterId: host.rosterId, phoneKey: host.phoneKey, phoneShared: share && !known, strictName: !host.rosterId })));
      let saved = id ? app.roster.find((person) => person.id === id) : null;
      if (saved && foldText(saved.name) !== foldText(host.name)) saved = null;
      if (share && saved && saved.phoneShared !== true && saved.phoneOwnerUid === actor().uid) {
        try { await app.store.setPhoneShared({ rosterId: id }, true); } catch { /* el dueño lo cambia desde el perfil */ }
        saved = app.roster.find((person) => person.id === id) || saved;
      }
      const visible = share || saved?.phoneShared === true;
      const waiting = offset >= place.main;
      hostId = await saveStep(hostStep, '', () => app.store.addPlayer(m, {
        name: host.name,
        shortName: saved?.shortName || '',
        phone: host.phone || '',
        rosterId: id,
        phoneKey: host.phoneKey || saved?.phoneKey || '',
        hasPhone: host.hasPhone === true || saved?.hasPhone === true,
        phoneShared: visible,
        ...signup,
      }, app.who, { waiting, tentative: tentative === true && !waiting }));
      if (!waiting) await saveStep(hostStep, '', () => saveStep('al descontar saldo', '', () => applyAutoCredit(hostId)));
      hostName = host.name;
      offset = 1;
      if (opts.reveal === true) app.revealPlayerId = hostId;
    }
    for (const [index, friend] of friends.entries()) {
      const waiting = offset >= place.main;
      const guestStep = `con el invitado ${index + 1}`;
      const friendId = await saveStep(guestStep, '', () => app.store.addPlayer(m, {
        ...signup,
        name: friend.name,
        shortName: friend.shortName || '',
        phone: friend.phone || '',
        rosterId: friend.rosterId || '',
        phoneKey: friend.phoneKey || '',
        hasPhone: friend.hasPhone === true,
        phoneShared: friend.phoneShared === true,
        invitedBy: hostId,
        invitedByName: hostName,
        guestAuto: friend.guestAuto === true,
      }, app.who, { waiting }));
      if (!waiting) await saveStep(guestStep, '', () => saveStep('al descontar saldo', '', () => applyAutoCredit(friendId)));
      offset += 1;
    }
    if (also.length) {
      const notes = await saveStep('al sumar los invitados a sus otros partidos del día', '', () => addGuestsToSameDay(also, friends, signup, m));
      if (notes.length) toast(notes.join(' · '), 4500);
    }
    if (opts.reveal === true && app.revealPlayerId) {
      const shown = app.revealPlayerId;
      settleRevealedPlayer();
      armRevealWatch(shown);
    }
  })(), msg);
  return true;
}

/**
 * Los otros partidos del mismo día en los que está anotado quien invita
 * (misma persona: personKey). Para sumarle los mismos invitados ahí también.
 */
function sameDayHostMatches(m, host) {
  if (!host?.id || host.invitedBy) return [];
  const key = personKey(host, app.players);
  if (!key) return [];
  const out = [];
  for (const match of app.matches || []) {
    if (match.id === m.id || match.date !== m.date || match.cancelled === true) continue;
    const there = matesOf(match.id).find((player) => !player.invitedBy && personKey(player, app.players) === key);
    if (!there) continue;
    const blocked = addBlock(match) || inviteBlock(matesOf(match.id), there.id);
    out.push({ match, host: there, blocked });
  }
  return out.sort((a, b) => String(a.match.time || '').localeCompare(String(b.match.time || '')) || String(a.match.id).localeCompare(String(b.match.id)));
}

function sameDayLine({ match, host }, from) {
  const free = Math.max(0, capOf(match) - playersOf(match.id).length);
  const room = host.waiting === true ? 'él está en espera' : free === 0 ? 'completo: van a la espera' : free === 1 ? 'queda 1 lugar' : `quedan ${free} lugares`;
  const place = placeOf(match);
  return [`${match.time || '--:--'} hs`, place === placeOf(from) ? '' : place, room].filter(Boolean).join(' · ');
}

/**
 * Suma los mismos invitados (mismo nombre, invitados por la misma persona)
 * en cada partido elegido. De a un jugador, en orden. Lo que ya está no se
 * repite; lo que no entra va a la espera, como en el partido de origen.
 */
async function addGuestsToSameDay(targets, friends, signup, source) {
  const notes = [];
  for (const { match, host } of targets) {
    const label = `${match.time || '--:--'} hs`;
    const blocked = addBlock(match) || inviteBlock(matesOf(match.id), host.id);
    if (blocked) { notes.push(`${label}: ${blocked}`); continue; }
    // v255: «Invitado 1» ya anotado ahí es el mismo que «Invitado 1 (Nico M.)».
    const there = friendNamesOf(match.id, host.id);
    const fresh = friends.filter((friend) => !there.some((name) => normName(name) === normName(friend.name) || (friend.guestAuto === true && sameGuestName(name, friend.name))));
    const todo = fresh.filter((friend) => !guestMatchConflict(matesOf(match.id), { name: friend.name, phone: friend.phone || '', rosterId: friend.rosterId || '', phoneKey: friend.phoneKey || '', hasPhone: friend.hasPhone === true, guestAuto: friend.guestAuto === true }));
    const clash = fresh.filter((friend) => !todo.includes(friend)).map((friend) => friend.name);
    if (clash.length) notes.push(`${label}: ${joinNames(clash)} ya figura${clash.length > 1 ? 'n' : ''} en ese partido`);
    if (!todo.length) { if (!clash.length) notes.push(`${label}: ya estaban`); continue; }
    const overLimit = limitBlock(match, matesOf(match.id), signupOwner(match.id === source?.id ? signup : signupForMatch(match, signup, actor())), todo.length, actor());
    if (overLimit) { notes.push(`${label}: ${overLimit}`); continue; }
    const place = placeGroup({ mainCount: playersOf(match.id).length, capacity: capOf(match), count: todo.length, forceWait: host.waiting === true });
    let offset = 0;
    for (const friend of todo) {
      const thereSignup = match.id === source?.id ? signup : signupForMatch(match, signup, actor());
      let friendId = '';
      try { friendId = await app.store.addPlayer(match, {
        ...thereSignup,
        name: friend.name,
        shortName: friend.shortName || '',
        phone: friend.phone || '',
        rosterId: friend.rosterId || '',
        phoneKey: friend.phoneKey || '',
        hasPhone: friend.hasPhone === true,
        phoneShared: friend.phoneShared === true,
        invitedBy: host.id,
        invitedByName: host.name,
        guestAuto: friend.guestAuto === true,
      }, app.who, { waiting: offset >= place.main }); } catch (error) {
        if (error?.code === 'overlap') { notes.push(`${label}: ${friend.name}: ${error.message}`); continue; }
        throw error;
      }
      if (offset < place.main) await applyAutoCredit(friendId);
      offset += 1;
    }
    notes.push(place.wait ? `${label}: también anotados · ${place.wait} en espera` : `${label}: también anotados`);
  }
  return notes;
}

function openPhoneForm(person) {
  if (!canEditRoster(person, actor())) { toast(EDIT_LOCK_TEXT); return; }
  if (phoneHidden(person)) { toast(PRIVATE_WA_TEXT); return; }
  openSheet(`
    <form id="phone-form" novalidate>
      <h3>WhatsApp de ${esc(person.name)}</h3>
      <p class="hint">Es opcional. Con el número se puede escribir y mandar el link de confirmación.</p>
      <label class="field"><span>Nombre</span><input id="phone-name" name="name" maxlength="60" autocomplete="name" autocapitalize="words" data-cap-words="1" value="${esc(person.name)}"></label>
      <label class="field"><span>WhatsApp</span><input name="phone" type="tel" inputmode="tel" autofocus autocomplete="off" placeholder="Ej: 11 1234-5678" value="${esc(person.phone ? displayFromWa(person.phone) : '')}">
        <div class="small muted" id="phone-hint">Característica + número. Sin 0 ni 15 también sirve.</div></label>
      <div class="field"><div class="err" id="phone-err"></div></div>
      <div class="sheet-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary" type="submit">Guardar</button></div>
    </form>`);
  const form = $('#phone-form');
  const hint = $('#phone-hint');
  form.phone.addEventListener('input', () => {
    const v = form.phone.value.trim();
    if (!v) { hint.className = 'small muted'; hint.textContent = 'Característica + número. Sin 0 ni 15 también sirve.'; return; }
    const parsed = normalizePhone(v);
    hint.className = parsed.ok ? 'ok' : 'err';
    hint.textContent = parsed.ok ? `✓ ${parsed.display}` : parsed.error;
  });
  form.onsubmit = (e) => {
    e.preventDefault();
    const name = form.name.value.trim().replace(/\s+/g, ' ');
    const raw = form.phone.value.trim();
    if (!name) { $('#phone-err').textContent = 'Poné el nombre.'; return; }
    if (!raw) { $('#phone-err').textContent = 'Poné el WhatsApp, o cancelá.'; return; }
    const parsed = normalizePhone(raw);
    if (!parsed.ok) { $('#phone-err').textContent = parsed.error; return; }
    const linked = app.players.filter((player) => playerMatchesPerson(player, person));
    closeSheet();
    app.mergingRosterId = person.id;
    run((async () => {
      try {
        const kept = await app.store.updateRoster(person.id, { name, phone: parsed.wa }) || person.id;
        if (kept !== person.id && location.hash.includes(encodeURIComponent(person.id))) {
          if (app.profileViaMatchId === person.id) app.profileViaMatchId = kept;
          location.hash = `#/jugador/${encodeURIComponent(kept)}`;
        }
        // v306: si se unió con una ficha existente y el nombre era el automático del invitado,
        // el anotado pasa al nombre agendado (no vuelve a «Invitado 1 (…)»).
        const keptPerson = kept !== person.id ? app.roster.find((row) => row.id === kept) : null;
        const keptName = keptPerson && isAutoGuestName(name) && !isAutoGuestName(keptPerson.name) ? String(keptPerson.name || '').trim() : '';
        for (const stale of linked) {
          const player = app.players.find((row) => row.id === stale.id) || stale;
          if (!canEditPlayer(player, actor())) continue;
          const rename = keptName && (isAutoGuestName(player.name) || player.guestAuto === true)
            ? { name: keptName, guestAuto: false }
            : {};
          if (phoneIdentity(player) === phoneIdentity({ phone: parsed.wa }) && player.rosterId === kept) {
            if (Object.keys(rename).length && String(player.name || '').trim() !== keptName) await app.store.updatePlayer(player.id, rename);
            continue;
          }
          await app.store.updatePlayer(player.id, { phone: parsed.wa, rosterId: kept, ...rename });
        }
      } finally {
        if (app.mergingRosterId === person.id) app.mergingRosterId = '';
      }
    })(), 'WhatsApp guardado');
  };
}

/* Agregar / editar jugador */
function sameGuestLabel(player, name) {
  const wasAuto = player?.guestAuto === true || (player?.guestAuto !== false && !!player?.invitedBy && isAutoGuestName(player?.name));
  return wasAuto && isAutoGuestName(name) && normName(player.name) === normName(name);
}

function rosterAlreadySaved(name, phone) {
  const wa = canonicalPhone(phone);
  if (wa) return rosterByPhone(app.roster, wa) || rosterByIdentity(app.roster, phoneIdentity({ phone: wa }));
  const clean = foldText(name);
  if (!clean) return null;
  return app.roster.find((person) => !phoneIdentity(person) && foldText(person.name) === clean) || null;
}

function tapLandsOnActionBar(event) {
  const bar = document.querySelector('#view .actionbar');
  if (!bar || !event) return false;
  const target = event.target;
  if (target && target.nodeType === 1 && bar.contains(target)) return true;
  const x = Number(event.clientX);
  const y = Number(event.clientY);
  if (!Number.isFinite(x) || !Number.isFinite(y) || (x === 0 && y === 0)) return false;
  const rect = bar.getBoundingClientRect();
  return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
}

/** El toque cayó en la barra fija. No abre al jugador que quedó debajo. */
function claimActionBarTap(event, match) {
  if (!tapLandsOnActionBar(event)) return false;
  const x = Number(event.clientX);
  const y = Number(event.clientY);
  const stack = Number.isFinite(x) && Number.isFinite(y) && document.elementsFromPoint
    ? document.elementsFromPoint(x, y)
    : [];
  if (!addBlock(match)) {
    if (stack.some((el) => el.id === 'btn-add-player')) openAddPlayer(match);
    else if (stack.some((el) => el.id === 'btn-add-wait')) openAddPlayer(match, { waiting: true });
  }
  return true;
}

function openAddPlayer(match, { waiting = false } = {}) {
  openPlayerForm(match, null, { add: true, waiting: waiting === true });
}

function openPlayerForm(m, p, opts = {}) {
  if (opts.add === true) p = null;
  if (!p) {
    const blocked = addBlock(m);
    if (blocked) { toast(blocked); return; }
  }
  const asWait = !p && opts.waiting === true;
  const editingFriend = !!p?.invitedBy;
  const offerRoster = editingFriend && !p.rosterId;
  const lockPhone = phoneHidden(p);
  const locked = p && !canEditPlayer(p, actor());
  const emptyPhoneHint = editingFriend
    ? 'Opcional. Con el número se puede escribir. Si no lo marcás, el WhatsApp queda privado.'
    : 'Opcional. Con el número se puede escribir y mandar el link. Igual se guarda en Jugadores.';
  const hostName = editingFriend ? friendHostName(p) : '';
  // El apodo se puede cambiar en cualquier jugador ya anotado (ver saveNick).
  const nickEditable = !!p && canWritePlayer(p, actorWithRole());
  const nickBefore = p ? nickOf(p, app.roster) : '';
  openSheet(`
    <form id="player-form" novalidate data-mode="${p ? 'edit' : 'add'}"${p?.id ? ` data-edit-id="${esc(p.id)}"` : ''}>
      <h3>${editingFriend ? 'Editar invitado' : p ? 'Editar jugador' : asWait ? 'Anotar en lista de espera' : 'Agregar jugador'}</h3>
      <div id="player-scroll">
      ${locked ? `<p class="hint edit-lock" id="edit-lock">${esc(EDIT_LOCK_TEXT)}</p>` : ''}
      <p class="hint">${esc(fmtWhen(m))}${p ? '' : asWait ? ' · Queda al final de la lista de espera' : ` · Lo anota ${esc(app.who)}`}</p>
      ${signupFields(p, m)}
      ${editingFriend ? `<p class="hint" id="friend-stays">Sigue siendo invitado de ${esc(hostName || 'quien lo invitó')}.</p>` : ''}
      ${p ? '' : `<label class="field"><span>Buscar guardados</span><div class="find-row"><input id="roster-find" name="find" autocomplete="off" autocapitalize="words" data-cap-words="1" placeholder="ERN, Pereira o parte del teléfono"><button type="button" class="btn find-add" id="roster-add-new" hidden aria-label="Agregar como nuevo">+</button></div></label>
      <ul class="roster-hits" id="roster-hits" hidden></ul>`}
      <label class="field"><span>Nombre</span><input id="player-name" name="name" ${p ? 'autofocus' : ''} autocomplete="off" autocapitalize="words" data-cap-words="1" maxlength="60" placeholder="Ej: Juan Pérez" value="${esc(p?.name || '')}"></label>
      ${p ? nickField(p) : ''}
      ${lockPhone ? `<p class="hint private-wa">${esc(PRIVATE_WA_TEXT)}</p>` : `<label class="field"><span>WhatsApp</span>${(!p || editingFriend) ? `<div class="phone-row"><input name="phone" type="tel" inputmode="tel" autocomplete="off" placeholder="Ej: 11 1234-5678" value="${esc(p ? displayFromWa(p.phone) : '')}">${waShareControl('wa-share', { named: true, checked: p?.phoneShared === true })}</div>` : `<input name="phone" type="tel" inputmode="tel" autocomplete="off" placeholder="Ej: 11 1234-5678" value="${esc(p ? displayFromWa(p.phone) : '')}">`}
        <div class="small muted" id="pf-phone">${esc(emptyPhoneHint)}</div></label>`}
      ${offerRoster ? '<label class="checkline" id="save-roster-line"><input type="checkbox" id="save-roster" name="saveRoster"><span>Guardar en Jugadores</span></label>' : ''}
      ${!p && !asWait ? '<label class="checkline"><input type="checkbox" id="player-tentative" name="tentative"> Anotar como pendiente de confirmación</label>' : ''}
      ${p ? '' : `<div class="friend-box" id="friend-box">
        ${guestQtyHtml(0)}
        <div id="friend-rows"></div>
        <p class="hint" id="friend-hint">Si dejás el nombre vacío, queda como Invitado 1 (su apodo o nombre), Invitado 2…</p>
      </div>`}
      <div class="field"><div class="err" id="pf-err"></div></div>
      </div>
      <div class="sheet-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary" type="submit"${locked ? ' disabled' : ''}>${p ? 'Guardar' : 'Agregar'}</button></div>
    </form>`);
  sheet.querySelector('.sheet-body')?.classList.add('player-sheet');
  bindPayDock();
  const form = $('#player-form');
  if (locked) {
    const canChangeSignup = canAdd(m, actor().uid);
    form.querySelectorAll('input, textarea, select').forEach((el) => {
      if (canChangeSignup && el.name === 'signedUpWith') return;
      if (nickEditable && el.name === 'shortName') return;
      el.disabled = true;
    });
    const save = form.querySelector('button[type=submit]');
    if (save && (canChangeSignup || nickEditable)) save.disabled = false;
    form.onsubmit = (e) => {
      e.preventDefault();
      if (form.dataset.mode !== 'edit' || !p || form.dataset.editId !== p.id) return;
      const signup = canChangeSignup ? readSignup(form) : {};
      const nick = nickEditable && form.shortName ? cleanShortName(form.shortName.value) : nickBefore;
      const nickChanged = nick !== nickBefore;
      const signupChanged = !!signup.signedUpWith && signup.signedUpWith !== (p.signedUpWith || '');
      if (!nickChanged && !signup.signedUpWith) return;
      const moveBlock = signupMoveBlock(m, p, signup);
      if (moveBlock) { toast(moveBlock); return; }
      closeSheet();
      run((async () => {
        if (signup.signedUpWith && (signupChanged || !nickChanged)) await app.store.updatePlayer(p.id, signup);
        if (nickChanged) await saveNick(p, nick, p.rosterId || '');
      })(), nickChanged ? 'Apodo actualizado' : 'Se anotó con actualizado');
    };
    return;
  }
  const hint = $('#pf-phone');
  if (form.phone) form.phone.addEventListener('input', () => {
    const v = form.phone.value.trim();
    if (!v) { hint.className = 'small muted'; hint.textContent = emptyPhoneHint; return; }
    const r = normalizePhone(v);
    hint.className = r.ok ? 'ok' : 'err';
    hint.textContent = r.ok ? `✓ ${r.display}` : r.error;
  });
  const find = $('#roster-find');
  let pickedId = '';
  let refreshGuestHint = () => {};
  // v255: el jugador nuevo con invitados: el apodo de la ficha elegida, si no el Nombre escrito.
  const newHostLabel = () => {
    const typed = String(form.name?.value || '').trim();
    const person = pickedId ? app.roster.find((r) => r.id === pickedId) : null;
    if (person && foldText(person.name) === foldText(typed)) return cleanShortName(person.shortName) || typed;
    return typed;
  };
  let collapseHits = false;
  let queryAtPick = '';
  if (find) {
    const paint = () => {
      const hits = $('#roster-hits');
      const addNew = $('#roster-add-new');
      const q = find.value.trim();
      const matches = q ? searchRoster(rosterForOrganizer(app.roster, actor()), q).slice(0, 8) : [];
      const found = visibleRosterHits(matches, pickedId, collapseHits);
      if (addNew) addNew.hidden = !q || found.length > 0;
      hits.hidden = !found.length;
      hits.innerHTML = found.map((person) => {
        const taken = signupError(m.id, [{ name: person.name, phone: person.phone || '', rosterId: person.id, phoneKey: person.phoneKey, hasPhone: person.hasPhone === true }]);
        const detail = person.phone ? esc(displayFromWa(person.phone)) : phoneHidden(person) ? esc(PRIVATE_WA_TEXT) : 'Sin número';
        const on = person.id === pickedId;
        return `<li><button type="button" class="roster-hit${taken ? ' taken' : ''}${on ? ' on' : ''}${fichaSuspended(person)}" data-pick="${esc(person.id)}"${on ? ' aria-pressed="true"' : ''}${taken ? ' disabled' : ''}><b>${fichaName(person, person.name)}</b><small>${detail}</small>${taken ? `<small class="taken">${taken === ALREADY_IN_MATCH ? 'Ya anotado' : esc(taken)}</small>` : ''}</button></li>`;
      }).join('');
    };
    let pickedPhone = '';
    const selectPerson = (person) => {
      if (!person) return;
      pickedId = person.id;
      collapseHits = true;
      queryAtPick = find.value.trim();
      form.dataset.rosterPick = person.id;
      setTimeout(() => refreshGuestHint(), 0);
      form.name.value = person.name;
      pickedPhone = '';
      if (form.phone && person.phone && !phoneHidden(person)) {
        pickedPhone = displayFromWa(person.phone);
        form.phone.value = pickedPhone;
        form.phone.dispatchEvent(new Event('input', { bubbles: true }));
      }
      const share = $('#wa-share');
      if (share && person.phoneShared === true) share.checked = true;
      paint();
    };
    const chooseHit = (e) => {
      const btn = e.target.closest('[data-pick]');
      if (!btn || btn.disabled) return;
      const person = app.roster.find((r) => r.id === btn.dataset.pick);
      if (!person) return;
      selectPerson(person);
    };
    bindComposedSearch(find, () => {
      if (find.value.trim() !== queryAtPick) collapseHits = false;
      paint();
    });
    form.name.addEventListener('input', () => {
      refreshGuestHint();
      const person = pickedId ? app.roster.find((r) => r.id === pickedId) : null;
      if (person && foldText(person.name) !== foldText(form.name.value)) {
        if (form.phone && pickedPhone && form.phone.value.trim() === pickedPhone) {
          form.phone.value = '';
          form.phone.dispatchEvent(new Event('input', { bubbles: true }));
        }
        pickedId = '';
        pickedPhone = '';
        collapseHits = false;
        delete form.dataset.rosterPick;
        paint();
      }
    });
    $('#roster-add-new').onclick = () => {
      const text = find.value.trim();
      if (!text) return;
      pickedId = '';
      collapseHits = false;
      delete form.dataset.rosterPick;
      form.name.value = text;
      paint();
      if (!focusField(form.name)) {
        const next = [...form.querySelectorAll('input, textarea, select')].find((el) => el !== find && !el.disabled && !String(el.value || '').trim() && el.type !== 'checkbox');
        focusField(next);
      }
    };
    // El dedo sobre un resultado no elige al apoyar: si se mueve o la lista
    // scrollea, es un desliz. El tap (soltar sin moverse) sí elige, también
    // cuando el click se pierde porque el teclado se cierra.
    const hitsEl = $('#roster-hits');
    const playerScroll = $('#player-scroll');
    let gesture = null;
    let ignoreClick = false;
    const stopWatch = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
    const onMove = (event) => {
      if (!gesture || event.pointerId !== gesture.pointerId) return;
      const dx = event.clientX - gesture.x;
      const dy = event.clientY - gesture.y;
      if (Math.hypot(dx, dy) > 10) gesture.moved = true;
    };
    const onCancel = (event) => {
      if (!gesture || event.pointerId !== gesture.pointerId) return;
      gesture = null;
      ignoreClick = true;
      stopWatch();
    };
    const onUp = (event) => {
      if (!gesture || event.pointerId !== gesture.pointerId) return;
      const dx = event.clientX - gesture.x;
      const dy = event.clientY - gesture.y;
      const hitsScrolled = Math.abs(hitsEl.scrollTop - gesture.hitsTop) > 1 || gesture.hitsMoved === true;
      const pageScrolled = playerScroll && Math.abs(playerScroll.scrollTop - gesture.pageTop) > 1;
      const current = gesture;
      gesture = null;
      stopWatch();
      const dragged = !tapChose({
        dx,
        dy,
        scrolled: hitsScrolled || (Math.hypot(dx, dy) > 10 && pageScrolled),
      });
      if (dragged) { ignoreClick = true; return; }
      // El click que sigue al tap no puede elegir otra fila si la lista se movió.
      ignoreClick = true;
      const person = app.roster.find((row) => row.id === current.id);
      if (person) selectPerson(person);
    };
    hitsEl.addEventListener('pointerdown', (event) => {
      const btn = event.target.closest('[data-pick]');
      if (!btn || btn.disabled) return;
      if (event.isPrimary === false) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      stopWatch();
      gesture = {
        x: event.clientX,
        y: event.clientY,
        hitsTop: hitsEl.scrollTop,
        pageTop: playerScroll ? playerScroll.scrollTop : 0,
        pointerId: event.pointerId,
        id: btn.dataset.pick,
        moved: false,
        hitsMoved: false,
      };
      ignoreClick = false;
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onCancel);
    });
    hitsEl.addEventListener('scroll', () => { if (gesture) gesture.hitsMoved = true; }, { passive: true });
    hitsEl.addEventListener('click', (event) => {
      if (ignoreClick) { ignoreClick = false; return; }
      if (gesture) return;
      chooseHit(event);
    });
    setTimeout(() => {
      if (!form.isConnected) return;
      const active = document.activeElement;
      if (active && active !== document.body && form.contains(active) && active !== find) return;
      find.focus();
    }, 50);
  }
  const hostOfForm = () => {
    const name = String(form.name?.value || '').trim();
    const person = pickedId ? app.roster.find((r) => r.id === pickedId) : null;
    const usePick = !!(person && foldText(person.name) === foldText(name));
    const phoneRaw = form.phone ? form.phone.value.trim() : '';
    const parsed = phoneRaw ? normalizePhone(phoneRaw) : null;
    const phone = parsed?.ok ? parsed.wa : (usePick ? (person.phone || '') : '');
    return {
      name,
      rosterId: usePick ? person.id : '',
      phone,
      phoneKey: usePick ? (person.phoneKey || '') : '',
      hasPhone: usePick ? (person.hasPhone === true || !!phone) : !!phone,
    };
  };
  if ($('#friend-count')) refreshGuestHint = bindGuestQty({ min: 0, value: 0, taken: [], match: m, hostLabel: newHostLabel, hostOfForm }).refreshHint;
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (form.dataset.mode !== 'edit' || !p || form.dataset.editId !== p.id) p = null;
    const name = form.name.value.trim();
    const phoneRaw = form.phone ? form.phone.value.trim() : null;
    if (!name) { $('#pf-err').textContent = 'Poné el nombre.'; return; }
    let phone = '';
    if (phoneRaw) {
      const r = normalizePhone(phoneRaw);
      if (!r.ok) { $('#pf-err').textContent = r.error; return; }
      phone = r.wa;
    }
    if (p) {
      const share = $('#wa-share')?.checked === true;
      const saveRoster = !editingFriend || !!p.rosterId || $('#save-roster')?.checked === true;
      const stillAuto = sameGuestLabel(p, name);
      const phoneForCheck = phoneRaw === null ? (p.phone || '') : phone;
      const candidate = {
        name,
        phone: phoneForCheck,
        phoneKey: phoneRaw === null ? (p.phoneKey || '') : '',
        hasPhone: phoneRaw === null ? p.hasPhone === true : !!phone,
        rosterId: p.rosterId || '',
        invitedBy: p.invitedBy || '',
        guestAuto: stillAuto,
      };
      const twin = alreadyInMatch(matesOf(m.id), candidate, { exceptId: p.id, roster: false });
      if (twin) {
        $('#pf-err').textContent = duplicateText(twin, candidate);
        return;
      }
      const savingNewRoster = offerRoster && $('#save-roster')?.checked === true;
      const signup = readSignup(form);
      const moveBlock = signupMoveBlock(m, p, signup);
      if (moveBlock) { $('#pf-err').textContent = moveBlock; return; }
      const nick = nickEditable && form.shortName ? cleanShortName(form.shortName.value) : nickBefore;
      const nickChanged = nick !== nickBefore;
      if (savingNewRoster) {
        const known = rosterAlreadySaved(name, phoneForCheck);
        const knownCandidate = known ? { name: known.name, phone: known.phone || phoneForCheck, phoneKey: known.phoneKey, hasPhone: known.hasPhone === true, rosterId: known.id } : null;
        const knownTwin = knownCandidate ? alreadyInMatch(matesOf(m.id), knownCandidate, { exceptId: p.id }) : null;
        if (knownTwin) {
          $('#pf-err').textContent = duplicateText(knownTwin, knownCandidate);
          return;
        }
      }
      const staysNamedGuest = editingFriend && !phoneForCheck && !candidate.rosterId && !savingNewRoster;
      const promoRenames = staysNamedGuest
        ? sameDayPromoGuestRenames({ player: p, newName: name, players: app.players, matches: knownMatches() })
        : [];
      for (const other of promoRenames) {
        const mates = app.players.filter((item) => item.matchId === other.matchId);
        if (alreadyInMatch(mates, { ...candidate, invitedBy: other.invitedBy }, { exceptId: other.id, roster: false })) {
          $('#pf-err').textContent = `${name} ya está en otro partido de ese día.`;
          return;
        }
      }
      closeSheet();
      run((async () => {
        const id = saveRoster
          ? await linkedRosterId({ name, phone: phoneRaw === null ? '' : phone, rosterId: p.rosterId, phoneKey: p.phoneKey, phoneShared: share })
          : (p.rosterId || '');
        const savedTwin = savingNewRoster && id ? alreadyInMatch(matesOf(m.id), { ...candidate, rosterId: id }, { exceptId: p.id }) : null;
        if (savedTwin) {
          toast(duplicateText(savedTwin, { ...candidate, rosterId: id }));
          return;
        }
        const patch = { name, ...(id ? { rosterId: id } : {}) };
        if (phoneRaw !== null) {
          patch.phone = phone;
          if ($('#wa-share')) patch.phoneShared = share;
        }
        if (editingFriend) {
          patch.invitedBy = p.invitedBy;
          const freshHost = directHostName(p);
          if (freshHost) patch.invitedByName = freshHost;
          patch.guestAuto = stillAuto;
        }
        Object.assign(patch, signup);
        const oldKey = staysNamedGuest ? personKey(p, app.players) : '';
        await app.store.updatePlayer(p.id, patch);
        for (const other of promoRenames) {
          await app.store.updatePlayer(other.id, {
            name,
            invitedBy: other.invitedBy,
            ...(other.invitedByName ? { invitedByName: other.invitedByName } : {}),
            guestAuto: stillAuto,
          });
        }
        if (oldKey) {
          const renamedIds = new Set([p.id, ...promoRenames.map((row) => row.id)]);
          const preview = app.players.map((item) => (renamedIds.has(item.id) ? { ...item, name } : item));
          const newKey = personKey({ ...p, name }, preview);
          if (newKey && newKey !== oldKey) await app.store.moveCredit(oldKey, newKey, name);
        }
        if (nickChanged) await saveNick(p, nick, id || '');
      })(), promoRenames.length ? 'Nombre actualizado en los partidos del día' : (editingFriend ? 'Invitado actualizado' : 'Jugador actualizado'));
      return;
    }
    const person = pickedId ? app.roster.find((r) => r.id === pickedId) : null;
    const usePick = person && foldText(person.name) === foldText(name);
    const host = usePick
      ? {
          name: person.name,
          phone: phone || person.phone || '',
          rosterId: person.id,
          phoneKey: person.phoneKey || '',
          hasPhone: person.hasPhone === true || !!phone,
          phoneShared: $('#wa-share')?.checked === true,
        }
      : { name, phone, phoneShared: $('#wa-share')?.checked === true };
    const hostLabel = usePick ? (cleanShortName(person.shortName) || person.name) : name;
    const mates = matesOf(m.id);
    const twin = alreadyInMatch(mates, host);
    if (twin) {
      $('#pf-err').textContent = duplicateText(twin, host);
      return;
    }
    // v287: compara contra el nombre visible y contra el guardado (fila y
    // base de la ficha). En el texto va el que se ve en la lista.
    const incomingName = hostLabel || host.name;
    const similar = similarListedNames(incomingName, mates, {
      nameOf: shownName,
      alsoNames: storedPlayerNames,
      exceptRosterId: host.rosterId || '',
    });
    if (similar.length) {
      const ok = await askConfirm(similarPlayerAsk(incomingName, similar), { okText: 'Agregar igual', alert: true });
      if (!ok) return;
    }
    const result = await addSignedPlayer(m, host, asWait, !!$('#player-tentative')?.checked, friendRowValues(), { reveal: true, hostLabel });
    if (isDuplicateText(result) || result === SUSPENDED_TEXT) $('#pf-err').textContent = result;
  };
}

function friendRowValues() {
  return [...document.querySelectorAll('#friend-rows input.friend-name')].map((input) => ({
    text: input.value,
    rosterId: input.dataset.rosterId || '',
  }));
}

/** El texto escrito, y la ficha de Jugadores solo si sigue siendo ese nombre. */
function guestsFromRows(rows, taken, hostLabel = '') {
  const list = rows || [];
  const texts = list.map((row) => (typeof row === 'string' ? row : row?.text || ''));
  return resolveFriendNames(texts, taken, hostLabel).map((friend, index) => {
    const rosterId = typeof list[index] === 'object' ? String(list[index]?.rosterId || '') : '';
    const person = rosterId ? (app.roster || []).find((item) => item.id === rosterId) : null;
    return attachRosterGuest(friend, person);
  });
}
/* Pago del jugador */
function moneyText(amount) {
  if (!amount) return '';
  return String(amount).replace('.', ',');
}
function readMoney(raw) {
  if (String(raw ?? '').trim() === '') return { ok: true, amount: 0 };
  return parseAmount(raw);
}
const PAYMENT_KIND = { cash: 'Efectivo', transfer: 'Transferencia', credit: 'Crédito', pending: 'Transfiere después', received: 'Pago' };

function paymentShareLabel(share) {
  const kind = PAYMENT_KIND[share?.kind] || 'Pago';
  const who = String(share?.name || '').trim();
  if (!who) return `${kind} ${formatARS(share?.amount || 0)}`;
  // La fila pendiente se lee igual que la etiqueta: «Transfiere después $… · a Gustavo».
  return `${kind} ${formatARS(share?.amount || 0)}${share?.kind === 'pending' ? ` · a ${who}` : ` · ${who}`}`;
}

function canAnnulPayment(player, share) {
  const me = actor();
  const name = String(share?.name || '').trim();
  // «Gus» y «Gustavo» son el mismo organizador. Un pendiente viejo sin nombre también se puede sacar.
  if (share?.kind === 'pending') {
    if (!name) return true;
    return sameOrganizerIdentity(name, me) || sameOrganizerIdentity(player?.paidUpdatedBy, me) || sameOrganizerIdentity(player?.pendingTo, me);
  }
  if (name) return sameOrganizerIdentity(name, me);
  return sameOrganizerIdentity(player?.paidUpdatedBy, me);
}

const PAY_X_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

// v292: los pendientes de confirmar van arriba de la hoja de pago. La ❌ de cancelar es solo de quien los cargó.
// v292b: quien tiene que confirmar el pago (toUid) ve ✅ y ❌ en esa misma fila, y no la ❌ de cancelar.
/** v294: aviso (no frena nada) si otro organizador ya cargó un pendiente de confirmar para este jugador. */
function awaitingWarningHtml(player) {
  const text = awaitingWarningText(foreignAwaitingAuthors(player, actor().uid, staffUsers(app.users)));
  return text ? `<p class="hint pay-warn" id="pay-awaiting-warn" role="status">⚠️ ${esc(text)}</p>` : '';
}

function awaitingSheetList(player) {
  const items = awaitingItems(player);
  if (!items.length) return '';
  const uid = actor().uid;
  return `<ul class="pay-recorded" id="pay-awaiting-list">${items.map((item) => {
    const label = awaitingItemText(item);
    let actions = '';
    if (uid && item.toUid === uid) {
      actions = `<button type="button" class="pay-mark" data-sheet-confirm="ok" data-item="${esc(item.id)}" aria-label="Confirmar este pago">✅</button><button type="button" class="pay-mark" data-sheet-confirm="no" data-item="${esc(item.id)}" aria-label="Rechazar este pago">❌</button>`;
    } else if (canCancelAwaiting(item, uid)) {
      actions = `<button type="button" class="pay-x" data-cancel-awaiting="${esc(item.id)}" aria-label="Cancelar ${esc(label)}">${PAY_X_SVG}</button>`;
    }
    return `<li class="pay-pending-row"><span>${esc(label)}</span>${actions}</li>`;
  }).join('')}</ul>`;
}

function bindAwaitingCancel(root, player, m, opts) {
  if (!root) return;
  root.querySelectorAll('[data-cancel-awaiting]').forEach((btn) => {
    btn.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      void cancelAwaiting(player.id, btn.dataset.cancelAwaiting);
    };
  });
  root.querySelectorAll('[data-sheet-confirm]').forEach((btn) => {
    btn.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      void resolveAwaitingInSheet(m, player.id, btn.dataset.item, btn.dataset.sheetConfirm === 'ok', opts);
    };
  });
}

/** ✅ o ❌ del receptor desde la hoja de pago: la misma lógica que en el aviso de arriba. */
async function resolveAwaitingInSheet(m, playerId, itemId, accept, opts = {}) {
  try {
    await resolveAwaiting(playerId, [itemId], accept);
  } catch (error) {
    if (isRosterDenied(error) || error?.code === 'permission-denied') showError('No se pudo guardar. Probá de nuevo en un rato.');
    else askNotice(saveErrorText(error, error?.message || 'No se pudo guardar.'));
    return;
  }
  toast(accept ? 'Pago confirmado' : 'Pago rechazado');
  app.confirmPicks?.delete(`${playerId}|${itemId}`);
  pendingRender = false;
  render();
  paintConfirmTop();
  const fresh = app.players.find((row) => row.id === playerId);
  const matchNow = knownMatches().find((row) => row.id === (fresh?.matchId || m?.id)) || m;
  if (!fresh || !matchNow) { closeSheet(); return; }
  if (canAdd(matchNow, actor().uid)) openPaymentForm(matchNow, fresh, opts);
  else if (awaitingItems(fresh).some((row) => row.toUid === actor().uid)) openAwaitingSheet(matchNow, fresh);
  else closeSheet();
}

/** Para quien confirma un pago pero no puede anotar en ese partido: solo ve y resuelve los pendientes. */
function openAwaitingSheet(m, p) {
  if (!p || !m) return;
  app.refreshPaySheet = null;
  openSheet(`
    <div id="await-sheet">
      <h3>Pago</h3>
      <div class="pay-who">
        <p class="pay-when">${esc(fmtWhen(m))}</p>
        <p class="pay-name${suspendedClass(p)}">${suspendedName(p, p.name)}</p>
      </div>
      <div id="pay-status">${awaitingSheetList(p)}</div>
      <p class="hint">No podés anotar pagos en este partido: acá solo confirmás o rechazás lo pendiente.</p>
      <div class="sheet-actions"><button type="button" class="btn" data-close>Cerrar</button></div>
    </div>`);
  bindAwaitingCancel($('#pay-awaiting-list'), p, m, {});
}

/** Saca solo el pendiente. No toca ningún pago que el otro organizador haya cargado. */
async function cancelAwaiting(playerId, itemId) {
  const fresh = app.players.find((item) => item.id === playerId);
  const item = awaitingItems(fresh).find((row) => row.id === itemId);
  if (!item) {
    askNotice('Este pago ya no está pendiente.');
    if (typeof app.refreshPaySheet === 'function') app.refreshPaySheet();
    return;
  }
  if (!canCancelAwaiting(item, actor().uid)) return;
  const ok = await askConfirm(`¿Cancelar este pago pendiente de confirmar? ${awaitingItemText(item).replace('Pendiente de confirmar: ', '')}. No se toca ningún pago que ya haya cargado ${item.to}.`, { danger: true, okText: 'Cancelar pendiente' });
  if (!ok) return;
  const current = app.players.find((row) => row.id === playerId) || fresh;
  if (!awaitingItems(current).some((row) => row.id === itemId)) {
    askNotice('Este pago ya no está pendiente.');
    if (typeof app.refreshPaySheet === 'function') app.refreshPaySheet();
    return;
  }
  try {
    await app.store.updatePlayer(playerId, { awaiting: awaitingWithout(current, itemId) });
  } catch (error) {
    if (isRosterDenied(error) || error?.code === 'permission-denied') showError('No se pudo cancelar el pendiente. Probá de nuevo en un rato.');
    else askNotice(saveErrorText(error, error?.message || 'No se pudo cancelar el pendiente.'));
    return;
  }
  try {
    await app.store.logPlayerPago(playerId, {
      type: 'Anulado',
      method: item.kind === 'transfer' ? 'transferencia' : item.kind === 'credit' ? 'credito' : 'efectivo',
      amount: item.amount,
      paidTo: item.to,
      detail: 'Pendiente de confirmar',
    });
  } catch (error) { console.error(error); }
  toast('Pendiente cancelado');
  if (typeof app.refreshPaySheet === 'function') app.refreshPaySheet();
  pendingRender = false;
  render();
}

function recordedPaymentList(player, listId) {
  const rows = paymentShares(player);
  if (!rows.length) return '';
  return `<ul class="pay-recorded" id="${listId}">${rows.map((share, index) => {
    const label = paymentShareLabel(share);
    const x = canAnnulPayment(player, share)
      ? `<button type="button" class="pay-x" data-annul="${index}" aria-label="Anular ${esc(label)}">${PAY_X_SVG}</button>`
      : '';
    const pendingClass = share.kind === 'pending' ? ' class="pay-pending-row"' : '';
    return `<li${pendingClass}><span>${esc(label)}</span>${x}</li>`;
  }).join('')}</ul>`;
}

function bindAnnulList(root, player) {
  if (!root) return;
  root.querySelectorAll('[data-annul]').forEach((btn) => {
    btn.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      const share = paymentShares(player)[Number(btn.dataset.annul)];
      if (share) annulRecordedPayment(player, share);
    };
  });
}

function annulLogLines(before, after) {
  const rows = [];
  const bits = [
    ['cash', 'efectivo', after?.cashTo || before?.cashTo || ''],
    ['transfer', 'transferencia', after?.transferTo || before?.transferTo || ''],
    ['credit', 'credito', after?.creditTo || before?.creditTo || ''],
    ['pending', 'transferencia', after?.pendingTo || before?.pendingTo || ''],
  ];
  for (const [key, method, paidTo] of bits) {
    const diff = roundMoney((after?.[key] || 0) - (before?.[key] || 0));
    if (!diff) continue;
    rows.push({
      type: 'Anulado',
      method,
      amount: Math.abs(diff),
      detail: key === 'pending' ? 'Transfiere después' : '',
      paidTo,
    });
  }
  return rows;
}

function payBatchForShare(player) {
  return findPlayerPayBatch(app.payBatches, player);
}

/** v303: los Guardar no se escuchan al abrir la app. Antes de anular o recibir se leen los de este jugador. */
async function loadPayBatchesFor(player) {
  if (!player || typeof app.store?.loadPayBatchesFor !== 'function') return;
  const rows = await app.store.loadPayBatchesFor(player);
  if (Array.isArray(rows)) app.payBatches = rows;
}

function pendingPeersOf(player) {
  const fresh = app.players.find((item) => item.id === player?.id) || player;
  const batch = payBatchForShare(fresh);
  if (!batch || payBatchAddedPending(batch).length < 2) return { batch: null, peers: [] };
  const peers = payBatchPendingPeers(app.players, batch);
  if (!peers.some((row) => row.player.id === fresh.id)) return { batch: null, peers: [] };
  return { batch, peers };
}

function annulConfirmText(batch) {
  const ids = (batch?.payments || []).map((row) => row.playerId);
  const matches = new Set(ids.map((id) => app.players.find((player) => player.id === id)?.matchId).filter(Boolean));
  if (matches.size > 1) return '¿Anular este pago? También anula lo cargado en otros partidos.';
  if (ids.length > 1) return '¿Anular este pago? También anula lo cargado para los otros.';
  return '¿Anular este pago?';
}

async function finishAnnul(moves, writes, logs, batchId) {
  try {
    // v349: el saldo a favor se mira con el organizador del movimiento (puede ser otro), leído directo.
    // Antes se miraba solo la lista propia (app.credits), que no trae los saldos de otros organizadores.
    for (const move of moves) {
      if (!(move.delta < 0)) continue;
      const have = typeof app.store?.readCreditAmount === 'function'
        ? await app.store.readCreditAmount(move.personKey, move.organizerUid)
        : creditBalance(app.credits, move.personKey, move.organizerUid);
      if (roundMoney(-move.delta) > have) {
        askNotice('No alcanza el saldo a favor para anular este pago.');
        return false;
      }
    }
    // v349: saldos, pagos, registro y borrado del Guardar van juntos (todo o nada).
    await app.store.commitAnnul({ moves, writes, logs, batchId, who: app.who });
  } catch (error) {
    if (error?.code === 'invalid-credit' && /No alcanza el saldo/.test(String(error?.message || ''))) {
      askNotice('No alcanza el saldo a favor para anular este pago.');
      return false;
    }
    askNotice(saveErrorText(error, error?.message || 'No se pudo anular el pago.'));
    return false;
  }
  return true;
}

function playerWithPayment(player, input) {
  if (!input) return player;
  const rec = paymentRecord(input, app.who);
  if (!rec.ok) return player;
  return { ...player, ...rec.patch, id: player.id };
}
function reopenAfterAnnul(player, input) {
  const base = app.players.find((item) => item.id === player.id) || player;
  const updated = playerWithPayment(base, input);
  const matchNow = knownMatches().find((item) => item.id === updated.matchId);
  if ($('#pay-form') && matchNow) openPaymentForm(matchNow, updated);
  else if (matchNow) openPlayerMenu(matchNow, updated);
  // La hoja sigue abierta, así que el redibujado habitual queda en espera.
  // La tarjeta tiene que perder «Transfiere después» enseguida.
  pendingRender = false;
  render();
}

async function annulRecordedPayment(player, share) {
  const fresh = app.players.find((item) => item.id === player.id) || player;
  if (!canAnnulPayment(fresh, share)) return;
  // v300: la X de «Transfiere después» saca solo lo pendiente. Nunca deshace el Guardar entero:
  // eso borraba también el efectivo o la transferencia cobrados en el mismo pago.
  const onlyPending = share?.kind === 'pending';
  await loadPayBatchesFor(fresh);
  const grouped = onlyPending ? pendingPeersOf(fresh) : { batch: null, peers: [] };
  if (grouped.batch && grouped.peers.length) {
    if (grouped.peers.some((row) => String(row.player.pendingTo || '').trim() && !sameOrganizerIdentity(row.player.pendingTo, actor()))) {
      askNotice('Este pago se cargó junto con un cobro de otro organizador.');
      return;
    }
    if (!(await askConfirm('¿Anular «Transfiere después»? También se saca el de los otros jugadores de ese pago. Lo ya cobrado no se toca.', { danger: true, okText: 'Anular' }))) return;
    const writes = [];
    const logs = [];
    for (const row of grouped.peers) {
      const current = app.players.find((item) => item.id === row.player.id) || row.player;
      const before = payBatchSnapshot(current);
      const input = paymentWithoutShare(current, {
        kind: 'pending',
        amount: paymentParts(current).pending,
        name: String(current.pendingTo || current.paidUpdatedBy || '').trim(),
      });
      writes.push({ id: current.id, input });
      logs.push(...annulLogLines(before, snapshotAfterFallback(current, input)).map((entry) => ({ playerId: current.id, entry })));
    }
    const ok = await finishAnnul([], writes, logs, '');
    if (ok) reopenAfterAnnul(fresh, writes.find((row) => row.id === fresh.id)?.input);
    return;
  }
  const batch = onlyPending ? null : payBatchForShare(fresh);
  if (batch) {
    const names = payBatchCollectorNames(batch);
    if (names.some((name) => !sameOrganizerIdentity(name, actor()))) {
      askNotice('Este pago se cargó junto con un cobro de otro organizador.');
      return;
    }
    const plan = revertPayBatch(app.players, batch);
    if (!plan.ok) {
      askNotice('Este pago ya se modificó. No se puede anular.');
      return;
    }
    if (!(await askConfirm(annulConfirmText(batch), { danger: true, okText: 'Anular' }))) return;
    const again = revertPayBatch(app.players, payBatchForShare(app.players.find((item) => item.id === fresh.id) || fresh) || batch);
    if (!again.ok) {
      askNotice('Este pago ya se modificó. No se puede anular.');
      return;
    }
    const logs = again.payments.flatMap((row) => annulLogLines(row.before, row.after).map((entry) => ({ playerId: row.id, entry })));
    const ok = await finishAnnul(again.credits, again.payments, logs, batch.id);
    if (ok) reopenAfterAnnul(fresh, again.payments.find((row) => row.id === fresh.id)?.input);
    return;
  }
  if (!(await askConfirm('¿Anular este pago?', { danger: true, okText: 'Anular' }))) return;
  const current = app.players.find((item) => item.id === fresh.id) || fresh;
  const before = payBatchSnapshot(current);
  const input = paymentWithoutShare(current, share);
  const match = knownMatches().find((item) => item.id === current.matchId);
  const promo = promoForPlayer({ player: current, players: app.players, roster: app.roster, matches: knownMatches(), prices: livePrices() });
  const due = !match || match.cancelled === true || current.waiting === true || isFreePlay(current)
    ? 0
    : (promo ? Number(promo.share) : priceOfMatch(match, livePrices()));
  const key = personKey(current, app.players);
  const moves = [];
  for (const item of annulCreditDeltas(current, share, due)) {
    const who = collectorIdentity(item.name || actor().name);
    if (!who.uid || !key) {
      askNotice('No se puede anular este pago sin identificar al jugador y a quien cobró.');
      return;
    }
    moves.push({ personKey: key, organizerUid: who.uid, organizerName: who.name, name: current.name, delta: item.delta });
  }
  const after = snapshotAfterFallback(current, input);
  const logs = annulLogLines(before, after).map((entry) => ({ playerId: current.id, entry }));
  if (!logs.length && share?.amount > 0) {
    logs.push({
      playerId: current.id,
      entry: {
        type: 'Anulado',
        method: share.kind === 'cash' ? 'efectivo' : share.kind === 'credit' ? 'credito' : 'transferencia',
        amount: share.amount,
        detail: share.kind === 'pending' ? 'Transfiere después' : '',
        paidTo: share.name || '',
      },
    });
  }
  const ok = await finishAnnul(moves, [{ id: current.id, input }], logs, '');
  if (ok) reopenAfterAnnul(current, input);
}

function snapshotAfterFallback(player, input) {
  const rec = paymentRecord(input, app.who);
  if (!rec.ok) return payBatchSnapshot(player);
  return payBatchSnapshot({ ...player, ...rec.patch, id: player.id });
}

/**
 * v354: «Marcar transferencia como cobrada» solo lo puede tocar el organizador que recibe ese
 * «Transfiere después». A quién va: pendingTo; si no hay datos de cobrador, quien lo cargó.
 * Sin nombre (o «Sin especificar»), no hay otro organizador: queda como antes.
 */
function pendingReceiverName(player) {
  const directed = hasPaymentDirection(player);
  const name = String((directed ? player?.pendingTo : player?.paidUpdatedBy) || '').trim();
  if (!name || sameOrganizerIdentity(name, UNSPECIFIED)) return '';
  return name;
}
function canMarkTransferReceived(player) {
  const name = pendingReceiverName(player);
  return !name || sameOrganizerIdentity(name, actor());
}

function pendingTransferReminderRow(m, p, pending) {
  const view = withAgendaPhone(p);
  const phone = String(view?.phone || '').trim();
  const hidden = phoneHidden(view);
  const why = hidden ? PRIVATE_WA_TEXT : 'Sin número';
  const owed = playerDebt({ person: p, players: app.players, roster: app.roster, matches: knownMatches(), prices: livePrices(), organizer: actor(), playedOnly: true, ...rosterGate() });
  const debtDates = (owed.rows || []).map((row) => row.date);
  const text = transferReminderText(
    givenName(p, app.roster),
    transferReminderWhen(m?.date),
    debtDates.length >= 2 ? debtDates : (owed.rows?.length || 0),
  );
  const remind = phone && !hidden
    ? `<a class="btn pay-remind" id="btn-pending-remind" href="${esc(waHref(phone, text))}" target="_blank" rel="noopener">${ICON.wa}<span>Enviar recordatorio</span></a>`
    : `<button type="button" class="btn pay-remind" id="btn-pending-remind" disabled>${ICON.wa}<span>Enviar recordatorio</span></button>`;
  const shownInRow = paymentShares(p).some((share) => share.kind === 'pending' && share.amount > 0);
  const label = pendingStatusText(p) || `Transfiere después ${formatARS(pending)}`;
  const share = { kind: 'pending', name: String(p?.pendingTo || p?.paidUpdatedBy || '').trim(), amount: pending };
  const x = !shownInRow && canAnnulPayment(p, share)
    ? `<button type="button" class="pay-x" data-annul-pending="1" aria-label="Anular ${esc(label)}">${PAY_X_SVG}</button>`
    : '';
  const pill = shownInRow
    ? ''
    : `<ul class="pay-recorded" id="pay-pending-now"><li class="pay-pending-row"><span>${esc(label)}</span>${x}</li></ul>`;
  return `${pill}
      <div class="pay-receive-row" id="pay-receive-row">
        ${canMarkTransferReceived(p) ? '<button type="button" class="btn" id="btn-receive-pending">Marcar transferencia como cobrada</button>' : ''}
        ${remind}
      </div>
      ${phone && !hidden ? '' : `<p class="hint" id="pay-remind-why">${esc(why)}</p>`}`;
}

function openPaymentForm(m, p, opts = {}) {
  if (!p || !canAdd(m, actor().uid)) return;
  if (!app.guestPlayer) app.store?.ensureData?.('history');
  const back = typeof opts.returnTo === 'function' ? opts.returnTo : null;
  // v328: mientras un Guardar está en curso, otro toque en Guardar no dispara un segundo guardado.
  let paySaving = false;
  const leave = (job) => {
    paySaving = true;
    form.dataset.paySent = '1';
    if (!back) {
      closeSheet();
      return job;
    }
    return Promise.resolve(job).finally(() => {
      paySaving = false;
      delete form.dataset.paySent;
      const saveBtn = form.querySelector('button[type="submit"]');
      if (saveBtn?.isConnected) saveBtn.disabled = false;
    }).then(() => back());
  };
  const parts = paymentParts(p);
  const known = p.paid === true || p.paid === false || parts.pending > 0 || parts.split;
  const promo = promoOf(p);
  const directed = hasPaymentDirection(p);
  const staffDefault = loggedInStaffName();
  const initialTo = (kind) => {
    if (kind === 'cash') {
      const saved = directed ? p.cashTo : (p.paid === true ? p.receivedBy : '');
      return String(saved || '').trim() || staffDefault;
    }
    if (kind === 'transfer') {
      if (Array.isArray(p.transferParts) && p.transferParts.length > 1) return String(p.transferParts[0].to || '').trim() || staffDefault;
      const saved = directed ? p.transferTo : (p.paid === true ? p.receivedBy : '');
      return String(saved || '').trim() || staffDefault;
    }
    const saved = directed ? p.pendingTo : (parts.pending > 0 ? p.paidUpdatedBy : '');
    return String(saved || '').trim() || staffDefault;
  };
  const cashStart = known ? moneyText(parts.cash) : '';
  const transferStart = known ? moneyText(parts.transfer) : '';
  const pendingStart = known ? moneyText(parts.pending) : '';
  const creditStart = known ? moneyText(parts.credit) : '';
  const creditNow = creditBalance(app.credits, creditKeyFor(p, actor().uid), actor().uid);
  const partsHint = Array.isArray(p.transferParts) && p.transferParts.length > 1
    ? `<p class="hint" id="pay-parts">Transferencia repartida: ${p.transferParts.map((part) => `${esc(part.to)} ${esc(formatARS(part.amount))}`).join(' · ')}. Si cambiás el monto, queda en un solo organizador.</p>`
    : '';
  const receivedNote = p.transferReceivedAt
    ? `<p class="hint">La transferencia se marcó como cobrada${p.transferReceivedBy ? ` · ${esc(p.transferReceivedBy)}` : ''}.</p>`
    : '';
  openSheet(`
    <form id="pay-form" novalidate>
      <div id="pay-scroll">
      <h3>Pago</h3>
      <div class="pay-who" id="pay-who">
        <p class="pay-when" id="pay-when">${esc(fmtWhen(m))}</p>
        <p class="pay-name${suspendedClass(p)}" id="pay-name">${suspendedName(p, p.name)}</p>
      </div>
      <div id="pay-status"></div>
      <div id="pay-promo">${promoBadgeHtml(promo)}</div>
      ${receivedNote}
      <label class="checkline" id="free-play-line"><input type="checkbox" id="pay-free" name="freePlay"${isFreePlay(p) ? ' checked' : ''}><span>Juega gratis</span></label>
      <div class="special-line" id="special-promo-line">
        <label class="checkline"><input type="checkbox" id="pay-special" name="specialPromo"${hasSpecialPromo(p) ? ' checked' : ''}><span>Promo especial</span></label>
        <label class="special-money"><span>$</span><input type="text" id="pay-special-amount" name="specialPrice" inputmode="numeric" autocomplete="off" placeholder="0" value="${hasSpecialPromo(p) ? esc(moneyText(specialPriceOf(p))) : ''}" aria-label="Valor de la promo especial"${hasSpecialPromo(p) ? '' : ' disabled'}></label>
      </div>
      <p class="special-hint" id="special-promo-hint"${hasSpecialPromo(p) ? '' : ' hidden'}>Vale solo para ${esc(givenName(p, app.roster) || p.name)} en este partido.</p>
      <div id="pay-details">
        <label class="pay-apply" id="pay-oldest-line" hidden><input type="checkbox" id="pay-oldest"><span>Cancelar primero las deudas más viejas</span></label>
        <div id="pay-oldest-preview" hidden></div>
        <label class="pay-apply" id="pay-split-guests-line" hidden><input type="checkbox" id="pay-split-guests"><span>Dividir el pago entre él y sus invitados</span></label>
        <div id="pay-split-preview" hidden></div>
        <div class="field"><span>Efectivo</span>
          <div class="pay-money">
            <input name="cash" type="text" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(cashStart)}" aria-label="Efectivo">
            <select name="cashTo" aria-label="Quién cobró el efectivo"></select>
          </div>
        </div>
        <div class="field"><span>Transferencia</span>
          <div class="pay-money">
            <input name="transfer" type="text" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(transferStart)}" aria-label="Transferencia">
            <select name="transferTo" aria-label="Quién cobró la transferencia"></select>
          </div>
        </div>
        ${partsHint}
        <div class="field" id="pay-credit-field"><span>Descontar del crédito</span>
          <div class="pay-money">
            <input name="fromCredit" type="text" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(creditStart)}" aria-label="Descontar del crédito">
          </div>
          <div class="small muted" id="pay-credit-hint">Sale del saldo a favor con ${esc(loggedInStaffName())}. Tiene ${esc(formatARS(creditNow))}.</div>
        </div>
        <div class="field"><span>Transfiere después</span>
          <div class="pay-money">
            <input name="pending" type="text" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(pendingStart)}" aria-label="Transfiere después">
            <select name="pendingTo" aria-label="A quién le va a transferir"></select>
          </div>
        </div>
        <div id="pay-promo-split" hidden></div>
        <p class="hint pay-over" id="pay-over" hidden></p>
      </div>
      <div class="field"><div class="err" id="pay-err"></div></div>
      </div>
      <div class="sheet-actions"><button type="button" class="btn" ${back ? 'id="pay-back"' : 'data-close'}>Cancelar</button><button class="btn primary" type="submit">Guardar</button></div>
    </form>`);
  sheet.querySelector('.sheet-body')?.classList.add('pay-sheet');
  bindPayDock();
  const paintStatus = (player) => {
    const slot = $('#pay-status');
    if (!slot || !player) return;
    const stored = app.players.find((item) => item.id === player.id);
    const base = stored && (Number(stored.paidUpdatedAt) || 0) > (Number(player.paidUpdatedAt) || 0) ? stored : player;
    // Los pendientes de confirmar se leen siempre de lo guardado: cancelar uno no cambia paidUpdatedAt.
    const fresh = stored ? { ...base, awaiting: stored.awaiting ?? null } : base;
    const pending = paymentParts(fresh).pending;
    slot.innerHTML = `${awaitingWarningHtml(fresh)}${awaitingSheetList(fresh)}${recordedPaymentList(fresh, 'pay-recorded')}${pending > 0 ? pendingTransferReminderRow(m, fresh, pending) : ''}`;
    bindAwaitingCancel($('#pay-awaiting-list'), fresh, m, opts);
    bindAnnulList($('#pay-recorded'), fresh);
    slot.querySelectorAll('[data-annul-pending]').forEach((btn) => {
      btn.onclick = (event) => {
        event.preventDefault();
        event.stopPropagation();
        const amount = paymentParts(fresh).pending;
        annulRecordedPayment(fresh, {
          kind: 'pending',
          name: String(fresh.pendingTo || fresh.paidUpdatedBy || '').trim(),
          amount,
        });
      };
    });
    const receive = $('#btn-receive-pending');
    if (receive) receive.onclick = () => {
      const job = (async () => {
        const current = app.players.find((item) => item.id === fresh.id) || fresh;
        // v354: solo quien recibe la transferencia la marca como cobrada.
        if (!canMarkTransferReceived(current)) throw new Error('Solo quien recibe la transferencia puede marcarla como cobrada.');
        await loadPayBatchesFor(current);
        const peers = pendingPeersOf(current).peers;
        // v354: del mismo Guardar solo se marcan las transferencias que recibe este organizador.
        const ids = peers.length ? peers.map((row) => row.player.id).filter((id) => canMarkTransferReceived(app.players.find((item) => item.id === id) || current)) : [current.id];
        if (!ids.includes(current.id)) ids.unshift(current.id);
        if (current.id !== ids[0]) ids.sort((a, b) => (a === current.id ? -1 : b === current.id ? 1 : 0));
        for (const id of ids) {
          try {
            await app.store.markTransferReceived(id, app.who);
          } catch (error) {
            const fail = error instanceof Error ? error : new Error(String(error?.message || error));
            fail.playerId = id;
            fail.paymentWrite = true;
            if (error?.code) fail.code = error.code;
            throw fail;
          }
        }
      })();
      leave(run(job, 'Transferencia marcada como cobrada'));
    };
  };
  paintStatus(p);
  const form = $('#pay-form');
  const payBack = $('#pay-back');
  if (payBack && back) payBack.onclick = () => back();
  const paintSelect = (select, selected) => {
    const names = payStaffNames(m, [selected, ...paymentShares(p).map((share) => share.name)]);
    const current = names.find((name) => sameOrganizerIdentity(name, selected)) || names[0] || '';
    select.innerHTML = names.map((name) => `<option value="${esc(name)}"${sameOrganizerIdentity(name, current) ? ' selected' : ''}>${esc(name)}</option>`).join('');
    if (current) select.value = names.find((name) => sameOrganizerIdentity(name, current)) || names[0];
  };
  const specialBox = $('#pay-special');
  const specialInput = $('#pay-special-amount');
  const specialHint = $('#special-promo-hint');
  const readSpecial = () => {
    if (!specialBox?.checked) return { ok: true, value: null };
    const parsed = parsePriceInput(specialInput?.value ?? '');
    if (!parsed.ok) return { ok: false, error: parsed.error };
    return { ok: true, value: parsed.amount };
  };
  const draftSpecialValue = () => {
    const r = readSpecial();
    return r.ok ? r.value : specialPriceOf(p);
  };
  const effectivePlayer = () => {
    const spVal = draftSpecialValue();
    return { ...p, freePlay: $('#pay-free')?.checked === true, specialPrice: spVal };
  };
  const effectivePlayers = () => {
    const eff = effectivePlayer();
    return app.players.map((item) => (item.id === p.id ? eff : item));
  };
  const effectivePromo = () => promoForPlayer({ player: effectivePlayer(), players: effectivePlayers(), roster: app.roster, matches: app.matches, prices: livePrices() });
  const paintPrices = () => {
    const fresh = effectivePromo();
    const badge = $('#pay-promo');
    if (badge) badge.innerHTML = promoBadgeHtml(fresh);
  };
  paintSelect(form.cashTo, initialTo('cash'));
  paintSelect(form.transferTo, initialTo('transfer'));
  paintSelect(form.pendingTo, initialTo('pending'));
  paintPrices();
  app.refreshPaySheet = () => {
    if (!$('#pay-form')) return;
    paintStatus(p);
    paintSelect(form.cashTo, form.cashTo.value);
    paintSelect(form.transferTo, form.transferTo.value);
    paintSelect(form.pendingTo, form.pendingTo.value);
    paintPrices();
  };
  const caretAtEnd = (input) => {
    const end = String(input.value || '').length;
    try { input.setSelectionRange(end, end); } catch { /* type=number no deja elegir rango; estos campos son type=text */ }
  };
  // El precio entra solo con un tap: apoyar y soltar sin arrastrar.
  // En el celular el foco llega al apoyar el dedo, y si ahí se escribía el
  // monto, deslizar la hoja desde el campo lo completaba. Se anota el punto
  // en pointerdown y se descarta si el dedo se movió más de 10px o si la hoja
  // scrolleó antes de soltar. El cursor se manda al final después del foco,
  // porque el toque lo deja al principio. No se marca el texto.
  const bindAmountField = (input, { fillPrice = false, amountFor = null, onFilled = null } = {}) => {
    if (!input) return;
    let gesture = null;
    let acceptFocus = false;
    let armClick = false;
    let pending = [];
    const drop = () => { for (const timer of pending) clearTimeout(timer); pending = []; };
    const place = () => { if (document.activeElement === input) caretAtEnd(input); };
    const arm = () => {
      drop();
      armClick = true;
      place();
      pending.push(setTimeout(place, 0));
      requestAnimationFrame(() => { if (pending.length) place(); });
      pending.push(setTimeout(place, 40));
    };
    const maybeFill = () => {
      if (fillPrice) {
        const current = readMoney(input.value);
        if (current.ok && current.amount === 0) {
          const price = typeof amountFor === 'function' ? amountFor(input) : priceOfMatch(m, livePrices());
          // v302: sin monto para proponer (ya está todo en los otros campos), el campo queda vacío.
          if (price == null) return;
          input.value = moneyText(price) || '0';
          arm();
          if (typeof onFilled === 'function') onFilled();
          return;
        }
      }
      if (String(input.value || '').length) arm();
    };
    const scroller = () => document.querySelector('#pay-scroll');
    const drifted = (event) => {
      if (!gesture) return true;
      const box = scroller();
      const scrolled = box && Math.abs(box.scrollTop - gesture.scrollTop) > 1;
      const dx = event.clientX - gesture.x;
      const dy = event.clientY - gesture.y;
      return gesture.moved || scrolled || Math.hypot(dx, dy) > 10;
    };
    const stopWatch = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
    const onMove = (event) => {
      if (!gesture || event.pointerId !== gesture.pointerId) return;
      if (drifted(event)) gesture.moved = true;
    };
    const onCancel = (event) => {
      if (!gesture || event.pointerId !== gesture.pointerId) return;
      gesture = null;
      acceptFocus = false;
      stopWatch();
    };
    const onUp = (event) => {
      if (!gesture || event.pointerId !== gesture.pointerId) return;
      const moved = drifted(event);
      gesture = null;
      stopWatch();
      if (moved) { acceptFocus = false; return; }
      acceptFocus = true;
      if (document.activeElement === input) {
        acceptFocus = false;
        maybeFill();
      }
    };
    input.addEventListener('pointerdown', (event) => {
      if (event.isPrimary === false) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (document.activeElement === input) return;
      stopWatch();
      const box = scroller();
      gesture = {
        x: event.clientX,
        y: event.clientY,
        scrollTop: box ? box.scrollTop : 0,
        pointerId: event.pointerId,
        moved: false,
      };
      acceptFocus = false;
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onCancel);
    });
    scroller()?.addEventListener('scroll', () => { if (gesture) gesture.moved = true; }, { passive: true });
    input.addEventListener('focus', () => {
      if (gesture && !gesture.moved) return;
      if (!acceptFocus) return;
      acceptFocus = false;
      maybeFill();
    });
    input.addEventListener('click', () => {
      if (!armClick) return;
      armClick = false;
      place();
    });
    input.addEventListener('keydown', drop);
    input.addEventListener('input', drop);
  };
  // v302: con «Dividir el pago entre él y sus invitados», tocar Efectivo o Transferencia vacío propone la suma del
  // precio real (con promo) de él y de sus invitados que todavía deben, menos lo que ya está en los otros campos.
  // Si no falta nada, el campo queda vacío (null).
  const guestSplitDefault = (input) => {
    const matches = knownMatches();
    const prices = livePrices();
    const opts = { players: app.players, roster: app.roster, matches, prices, ...rosterGate() };
    const realPrice = (person) => {
      const promo = promoForPlayer({ player: person, players: app.players, matches, prices, roster: app.roster });
      if (promo) return Number(promo.share) || 0;
      return priceOfMatch(matches.find((item) => item.id === person.matchId) || m, prices);
    };
    const owed = roundMoney(guestPayees().reduce((sum, person) => sum + (amountOwed(person, opts) > 0 ? realPrice(person) : 0), 0));
    // v320: con «Cancelar primero las deudas más viejas» también tildado, se suman las deudas viejas del anfitrión.
    const oldOwed = bothOn() ? oldDebtsOnly().reduce((sum, row) => sum + (Number(row.owed) || 0), 0) : 0;
    const others = roundMoney([form.cash, form.transfer, form.pending, form.fromCredit]
      .filter((field) => field && field !== input)
      .reduce((sum, field) => { const read = readMoney(field.value); return sum + (read.ok ? read.amount : 0); }, 0));
    const left = roundMoney(owed + oldOwed - others);
    return left > 0 ? left : null;
  };
  const suggestedAmount = (input) => {
    if ((input === form.cash || input === form.transfer || input === form.pending) && splitBox?.checked && guestsOf(m.id, p.id).length) return guestSplitDefault(input);
    // v352: con «Cancelar primero las deudas más viejas», se propone todo lo que ese guardado cancelaría,
    // menos lo que ya está escrito en los otros campos (incluido el crédito).
    if ((input === form.cash || input === form.transfer || input === form.pending) && oldestBox?.checked) {
      if ($('#pay-free')?.checked) return null;
      const debts = debtsOf();
      if (debts.length >= 2) {
        const draft = effectivePlayer();
        const changed = draft.specialPrice !== specialPriceOf(p) || draft.freePlay !== isFreePlay(p);
        const rows = changed ? debtsOf(effectivePlayers()) : debts;
        const owed = rows.reduce((sum, row) => sum + (Number(row.owed) || 0), 0);
        const others = [form.cash, form.transfer, form.pending, form.fromCredit]
          .filter((field) => field && field !== input)
          .reduce((sum, field) => { const read = readMoney(field.value); return sum + (read.ok ? read.amount : 0); }, 0);
        const left = roundMoney(owed - others);
        return left > 0 ? left : null;
      }
    }
    const promo = effectivePromo();
    if (promo?.special) return promo.total;
    if (promo?.total > 0) return promo.total;
    return matchPriceForPlayer(effectivePlayer(), m, livePrices());
  };
  // v351: al abrir un pago ya guardado, los campos muestran solo lo de este partido.
  // Ese monto no se vuelve a repartir entre los demás partidos del día.
  const savedDayPayment = roundMoney(parts.cash + parts.transfer + parts.pending + parts.credit) > 0;
  const openedCollectors = {
    cash: form.cashTo.value,
    transfer: form.transferTo.value,
    pending: form.pendingTo.value,
  };
  const savedPaymentMode = () => {
    if (!savedDayPayment || oldestBox?.checked || splitBox?.checked) return '';
    const dayPromo = effectivePromo();
    if (!dayPromo || dayPromo.rows.length < 2) return '';
    const i = dayPromo.rows.findIndex((row) => row.player.id === p.id);
    if (i < 0) return '';
    const values = { cash: form.cash, transfer: form.transfer, pending: form.pending, credit: form.fromCredit };
    const now = {};
    for (const [key, input] of Object.entries(values)) {
      const parsed = readMoney(input.value);
      if (!parsed.ok) return '';
      now[key] = roundMoney(parsed.amount);
    }
    if (Object.keys(values).every((key) => now[key] === roundMoney(parts[key]))) return 'same';
    const total = roundMoney(now.cash + now.transfer + now.pending + now.credit);
    // Si escribe más que el precio de este partido, se reparte el pago entre el día como antes.
    if (total > 0 && total <= roundMoney(dayPromo.shares?.[i] ?? 0)) return 'edit';
    return '';
  };
  const unchangedSavedPayment = () => {
    if (savedPaymentMode() !== 'same' || $('#pay-free')?.checked) return false;
    const special = readSpecial();
    if (!special.ok || special.value !== specialPriceOf(p)) return false;
    return (parts.cash <= 0 || form.cashTo.value === openedCollectors.cash)
      && (parts.transfer <= 0 || form.transferTo.value === openedCollectors.transfer)
      && (parts.pending <= 0 || form.pendingTo.value === openedCollectors.pending);
  };

  const paintPromoSplit = () => {
    const box = $('#pay-promo-split');
    if (!box) return;
    const promo = effectivePromo();
    const blocked = splitBox?.checked || oldestBox?.checked;
    if (!promo || promo.rows.length < 2 || blocked) { box.hidden = true; box.innerHTML = ''; return; }
    const cashNow = readMoney(form.cash.value);
    const transferNow = readMoney(form.transfer.value);
    const pendingNow = readMoney(form.pending.value);
    const creditNow = readMoney(form.fromCredit.value);
    if (!cashNow.ok || !transferNow.ok || !pendingNow.ok || !creditNow.ok) { box.hidden = true; box.innerHTML = ''; return; }
    const shares = splitPaymentAcross({
      cash: cashNow.amount,
      transfer: transferNow.amount,
      pending: pendingNow.amount,
      credit: creditNow.amount,
    }, promo.rows.length);
    const planned = paymentPlan();
    const totals = planned
      ? planned.map((row) => roundMoney((row.applied?.used || []).reduce((sum, slice) => sum + slice.amount, 0) + (row.pendingTransfer || 0) + (row.fromCredit || 0)))
      : shares.map((share) => roundMoney(share.cash + share.transfer + share.pending + share.credit));
    const mode = savedPaymentMode();
    if (mode && planned?.length === 1) {
      // Los otros partidos muestran lo que ya tienen guardado: este pago no los cambia.
      const stored = (player) => {
        const x = paymentParts(app.players.find((item) => item.id === player.id) || player);
        return roundMoney(x.cash + x.transfer + x.pending + x.credit);
      };
      const all = promo.rows.map((row) => {
        const value = row.player.id === p.id
          ? (unchangedSavedPayment() ? stored(row.player) : totals[0])
          : stored(row.player);
        return '<li><span>' + esc(fmtWhen(row.match)) + '</span><b>' + esc(formatARS(value || 0)) + '</b></li>';
      }).join('');
      box.hidden = false;
      const text = unchangedSavedPayment()
        ? 'Pagos guardados de este día. Si guardás sin cambios, los pagos quedan como están.'
        : 'Este cambio se guarda solo en este partido.';
      box.innerHTML = '<p class="hint">' + text + '</p><ul class="pay-split-preview">' + all + '</ul>';
      return;
    }
    const uneven = totals.some((total, i) => i > 0 && total !== totals[0]);
    const lines = promo.rows.map((row, i) => `<li><span>${esc(fmtWhen(row.match))}</span><b>${esc(formatARS(totals[i] || 0))}</b></li>`).join('');
    const priceShares = promo.shares || [];
    const differentPrices = priceShares.some((price, i) => i > 0 && roundMoney(price) !== roundMoney(priceShares[0]));
    const odd = uneven && !differentPrices ? '<p class="hint">El peso que sobra queda en el primer partido.</p>' : '';
    const splitText = differentPrices ? 'Se reparte entre estos partidos.' : 'Se reparte en partes iguales entre estos partidos.';
    box.hidden = false;
    box.innerHTML = `<p class="hint">${splitText}</p><ul class="pay-split-preview">${lines}</ul>${odd}`;
  };
  const paymentPlan = () => {
    const cashNow = readMoney(form.cash.value);
    const transferNow = readMoney(form.transfer.value);
    const creditNow = readMoney(form.fromCredit.value);
    const pendingNow = readMoney(form.pending.value);
    if (!cashNow.ok || !transferNow.ok || !creditNow.ok || !pendingNow.ok) return null;
    const effP = effectivePlayer();
    const promo = (!oldestBox?.checked && !splitBox?.checked) ? effectivePromo() : null;
    let group = promo && promo.rows.length >= 2 ? promo.rows : [{ player: effP, match: m }];
    let shares;
    if (promo?.special && group.length >= 2) {
      const caps = promo.shares || group.map((row) => matchPriceForPlayer(row.player, row.match || m, livePrices()));
      const alloc = (amt, rem) => {
        let left = roundMoney(amt);
        return rem.map((cap, j) => {
          const take = j === rem.length - 1 ? left : roundMoney(Math.min(left, Math.max(0, cap)));
          left = roundMoney(left - take);
          return take;
        });
      };
      const cS = alloc(cashNow.amount, caps);
      const tS = alloc(transferNow.amount, caps.map((c, j) => Math.max(0, roundMoney(c - cS[j]))));
      const pS = alloc(pendingNow.amount, caps.map((c, j) => Math.max(0, roundMoney(c - cS[j] - tS[j]))));
      const rS = alloc(creditNow.amount, caps.map((c, j) => Math.max(0, roundMoney(c - cS[j] - tS[j] - pS[j]))));
      shares = group.map((_, j) => ({ cash: cS[j], transfer: tS[j], pending: pS[j], credit: rS[j] }));
    } else {
      shares = splitPaymentAcross({
        cash: cashNow.amount, transfer: transferNow.amount, pending: pendingNow.amount, credit: creditNow.amount,
      }, group.length);
    }
    const debts = olderDebts(p, group.map((row) => row.player.id));
    const ownOnly = group.length > 1 && !!savedPaymentMode();
    const ownIndex = ownOnly ? group.findIndex((row) => row.player.id === p.id) : -1;
    if (ownOnly && unchangedSavedPayment()) {
      // Guardar sin cambios no mueve dinero: ni deudas viejas ni saldo a favor.
      const used = [];
      if (parts.cash > 0) used.push({ kind: 'cash', name: form.cashTo.value, amount: parts.cash });
      if (parts.transfer > 0) used.push({ kind: 'transfer', name: form.transferTo.value, amount: parts.transfer });
      const applied = { used, uncovered: 0, settlements: [], credits: [] };
      return [{ applied, projected: applied, pending: [], player: group[ownIndex].player, match: group[ownIndex].match || m, pendingTransfer: parts.pending, fromCredit: parts.credit }];
    }
    if (ownOnly) {
      group = [group[ownIndex]];
      shares = [{ cash: cashNow.amount, transfer: transferNow.amount, pending: pendingNow.amount, credit: creditNow.amount }];
    }
    const planned = planRows({
      rows: group.map((row, i) => ({
        due: ownOnly ? (promo.shares[ownIndex] ?? 0) : group.length > 1 ? (promo.shares[i] ?? 0) : matchPriceForPlayer(row.player, row.match || m, livePrices()),
        signupName: row.player.signedUpWithName || row.player.addedBy || '',
        parts: (() => {
          // v299: lo que ya estaba cargado y no se tocó no se vuelve a anotar (ni queda pendiente de nadie).
          const keep = splitKeptNew(row.player, { cash: shares[i].cash, cashTo: form.cashTo.value, transfer: shares[i].transfer, transferTo: form.transferTo.value }, sameCollector);
          return receiptParts({
            cash: keep.cash.add, cashTo: form.cashTo.value,
            transfer: keep.transfer.add, transferTo: form.transferTo.value,
            credit: 0, creditTo: '',
            kept: [...keep.cash.kept.map((x) => ({ ...x, kind: 'cash' })), ...keep.transfer.kept.map((x) => ({ ...x, kind: 'transfer' }))],
          });
        })(),
      })),
      debts,
    });
    return planned.map((item, i) => ({ ...item, player: group[i].player, match: group[i].match || m, pendingTransfer: shares[i].pending, fromCredit: shares[i].credit }));
  };
  // v300e: el saldo a favor de un sobrante es siempre con el organizador que anotó al jugador (no con quien cobró).
  const leftoverNotes = (plan) => {
    const to = creditRecipient(p, m).name;
    return splitLeftoverCredit({ playerName: shownName(p), cashLeft: plan.cashLeft, cashTo: to, transferLeft: plan.transferLeft, transferTo: to });
  };
  const paintOverpay = () => {
    const box = $('#pay-over');
    if (!box) return;
    if (splitBox?.checked && guestsOf(m.id, p.id).length) {
      const plan = bothOn() ? combinedPlan()?.split : guestSplit();
      const notes = plan ? leftoverNotes(plan) : [];
      const extra = roundMoney(notes.reduce((sum, item) => sum + item.amount, 0));
      box.hidden = !(extra > 0);
      box.textContent = extra > 0
        ? `Paga ${formatARS(extra)} de más: ${notes.map((item) => `${formatARS(item.amount)} quedan como saldo a favor con ${item.name}`).join(', ')}.`
        : '';
      return;
    }
    // v300e: con «Cancelar primero las deudas más viejas» el sobrante que queda como saldo a favor se ve como una fila
    // verde al final de la lista de arriba («Saldo a favor con …»); abajo no se repite.
    if (oldestBox?.checked && debtsOf().length >= 2) {
      box.hidden = true;
      box.textContent = '';
      return;
    }
    const note = unchangedSavedPayment() ? { extra: 0, text: '', confirm: '' } : overpayText(paymentPlan() || []);
    box.hidden = !note.text;
    box.textContent = note.text;
  };
  // v321: al proponer el monto con un tap también se recalculan los resúmenes de deudas viejas y de dividir con invitados.
  const refreshPayHints = () => { paintGuestSplit(); paintOldest(); paintPromoSplit(); paintOverpay(); };
  for (const input of [form.cash, form.transfer, form.pending]) bindAmountField(input, { fillPrice: true, amountFor: suggestedAmount, onFilled: refreshPayHints });
  bindAmountField(form.fromCredit);
  const splitBox = $('#pay-split-guests');
  const splitLine = $('#pay-split-guests-line');
  const oldestBox = $('#pay-oldest');
  const oldestLine = $('#pay-oldest-line');
  const debtsOf = (debtPlayers = app.players) => {
    // v300f: junta las deudas de la misma persona por teléfono (p:) y por ficha (r:), abras el pago desde la fila que abras.
    const keys = personKeys(p, debtPlayers, app.roster);
    const me = actor();
    const rows = [];
    for (const other of debtPlayers) {
      // v329: tras la compensación, lo de «Transfiere después» es de quien lo va a cobrar.
      const owed = debtOwedTo(other, me, knownMatches().find((item) => item.id === other.matchId), amountOwed(other, { players: debtPlayers, roster: app.roster, matches: knownMatches(), prices: livePrices(), ...rosterGate() }), compensatedDateSet());
      if (!(owed > 0)) continue;
      if (!sharePersonKey(personKeys(other, debtPlayers, app.roster), keys)) continue;
      const match = knownMatches().find((item) => item.id === other.matchId);
      if (!match || match.cancelled === true) continue;
      rows.push({
        id: other.id,
        player: other,
        date: match.date || '',
        time: match.time || '',
        owed,
        label: [numericDate(match.date), shortHour(match.time)].filter(Boolean).join(' '),
      });
    }
    rows.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || String(a.id).localeCompare(String(b.id)));
    return rows;
  };
  const oldestPlan = () => {
    const cash = readMoney(form.cash.value);
    const transfer = readMoney(form.transfer.value);
    const pending = readMoney(form.pending.value);
    const credit = readMoney(form.fromCredit.value);
    if (!cash.ok || !transfer.ok || !pending.ok || !credit.ok) return null;
    return settleOldestDebts({
      cash: cash.amount,
      transfer: transfer.amount,
      pending: pending.amount,
      credit: credit.amount,
      debts: debtsOf(),
    });
  };
  // v300d: con «Cancelar primero las deudas más viejas», el efectivo y la transferencia que sobran después de
  // cubrir todas las deudas quedan como saldo a favor del jugador con quien los cobró (igual que el pago dividido).
  const oldestLeftoverNotes = (plan) => (plan ? leftoverNotes(plan) : []);
  const paintOldest = () => {
    const debts = debtsOf();
    if (oldestLine) oldestLine.hidden = debts.length < 2;
    const preview = $('#pay-oldest-preview');
    if (!preview) return;
    if (!oldestBox?.checked || debts.length < 2) { preview.hidden = true; preview.innerHTML = ''; return; }
    if (bothOn()) {
      const both = combinedPlan();
      if (!both) { preview.hidden = true; return; }
      const oldRows = both.old.rows;
      const oldLines = oldRows.map((row) => '<li><span>' + esc(row.label) + '</span><b>' + esc(formatARS(row.applied)) + '</b></li>').join('');
      const oldEmpty = oldRows.length ? '' : '<p class="hint">Con ese monto no se cubre ninguna deuda vieja.</p>';
      preview.hidden = false;
      preview.innerHTML = '<p class="hint" id="pay-both-old">1. Primero las deudas más viejas de ' + esc(shownName(p)) + '.</p><ul class="pay-split-preview">' + oldLines + '</ul>' + oldEmpty;
      return;
    }
    const plan = oldestPlan();
    if (!plan) { preview.hidden = true; return; }
    // v300e: el efectivo y la transferencia que sobran quedan como saldo a favor con el organizador que anotó al jugador:
    // fila verde al final de la lista. «Sobra … no entra» queda solo para lo que no puede ser saldo (transfiere después, crédito).
    const savedNotes = oldestLeftoverNotes(plan);
    const saved = roundMoney(savedNotes.reduce((sum, item) => sum + item.amount, 0));
    const creditRow = saved > 0 ? `<li class="pay-credit-row"><span>Saldo a favor con ${esc(savedNotes[0].name)}</span><b>${esc(formatARS(saved))}</b></li>` : '';
    const lines = plan.rows.map((row) => `<li><span>${esc(row.label)}</span><b>${esc(formatARS(row.applied))}</b></li>`).join('') + creditRow;
    const notSaved = roundMoney((plan.pendingLeft || 0) + (plan.creditLeft || 0));
    const extra = notSaved > 0 ? `<p class="hint">Sobra ${esc(formatARS(notSaved))}: no entra en estas deudas.</p>` : '';
    const empty = plan.rows.length ? '' : '<p class="hint">Con ese monto no se cubre ninguna deuda.</p>';
    preview.hidden = false;
    preview.innerHTML = `<p class="hint">Primero los partidos más viejos.</p><ul class="pay-split-preview">${lines}</ul>${empty}${extra}`;
  };
  // v320: «Cancelar primero las deudas más viejas» y «Dividir el pago entre él y sus invitados» juntos.
  // Primero se cancelan las deudas viejas solo del anfitrión (partidos anteriores al actual, sin contar los
  // partidos que cubre el reparto de hoy, por ejemplo la promo del día); con lo que queda se reparte entre
  // el anfitrión y sus invitados en el partido actual; lo que sobra queda como saldo a favor del anfitrión.
  const bothOn = () => oldestBox?.checked === true && splitBox?.checked === true
    && debtsOf().length >= 2 && guestsOf(m.id, p.id).length > 0;
  const oldDebtsOnly = () => {
    const covered = new Set([p.id]);
    for (const person of guestPayees()) {
      covered.add(person.id);
      const cap = guestPromoCap({ person, players: app.players, matches: knownMatches(), prices: livePrices(), roster: app.roster });
      for (const row of cap.rows || []) if (row.player?.id) covered.add(row.player.id);
    }
    const clock = (value) => { const t = String(value || '').trim(); return t.length === 4 ? '0' + t : t; };
    const curDate = String(m.date || '');
    const curTime = clock(m.time);
    return debtsOf().filter((row) => {
      if (covered.has(row.id) || row.player?.matchId === m.id) return false;
      const d = String(row.date || '');
      if (d !== curDate) return d < curDate;
      return clock(row.time) < curTime;
    });
  };
  const combinedPlan = () => {
    const cash = readMoney(form.cash.value);
    const transfer = readMoney(form.transfer.value);
    const pending = readMoney(form.pending.value);
    const credit = readMoney(form.fromCredit.value);
    if (!cash.ok || !transfer.ok || !pending.ok || !credit.ok) return null;
    const old = settleOldestDebts({
      cash: cash.amount, transfer: transfer.amount, pending: pending.amount, credit: credit.amount,
      debts: oldDebtsOnly(),
    });
    const split = allocateGuestPromo({
      people: guestPayees(),
      players: app.players,
      roster: app.roster,
      matches: knownMatches(),
      prices: livePrices(),
      cash: old.cashLeft,
      transfer: old.transferLeft,
      pending: old.pendingLeft,
      credit: old.creditLeft,
    });
    return { old, split };
  };
  const guestPayees = () => [p, ...guestsOf(m.id, p.id).slice().sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0) || String(a.id).localeCompare(String(b.id)))];
  const guestSplit = () => {
    const cash = readMoney(form.cash.value);
    const transfer = readMoney(form.transfer.value);
    const pending = readMoney(form.pending.value);
    const credit = readMoney(form.fromCredit.value);
    if (!cash.ok || !transfer.ok || !pending.ok || !credit.ok) return null;
    const effList = effectivePlayers();
    return allocateGuestPromo({
      people: guestPayees().map((x) => (x.id === p.id ? effectivePlayer() : x)),
      players: effList,
      roster: app.roster,
      matches: knownMatches(),
      prices: livePrices(),
      cash: cash.amount,
      transfer: transfer.amount,
      pending: pending.amount,
      credit: credit.amount,
    });
  };
  const paintGuestSplit = () => {
    const guests = guestsOf(m.id, p.id);
    if (splitLine) splitLine.hidden = guests.length === 0;
    const preview = $('#pay-split-preview');
    if (!preview) return;
    if (!splitBox?.checked || !guests.length) { preview.hidden = true; preview.innerHTML = ''; return; }
    const both = bothOn();
    const plan = both ? combinedPlan()?.split : guestSplit();
    if (!plan) { preview.hidden = true; return; }
    const step = both ? '<p class="hint" id="pay-both-split">2. Después, lo que queda se divide entre él y sus invitados en este partido.</p>' : '';
    const lines = plan.rows.map((row) => {
      const bits = [];
      if (row.cash > 0) bits.push(`Efectivo ${formatARS(row.cash)}`);
      if (row.transfer > 0) bits.push(`Transferencia ${formatARS(row.transfer)}`);
      if (row.pending > 0) bits.push(`Transfiere después ${formatARS(row.pending)}`);
      if (row.credit > 0) bits.push(`Crédito ${formatARS(row.credit)}`);
      const money = bits.length ? bits.join(' · ') : 'sin pago';
      return `<li><span class="${suspendedClass(row.person).trim()}">${suspendedName(row.person, shownName(row.person))}</span><b>${esc(money)}</b></li>`;
    }).join('');
    const notes = leftoverNotes(plan);
    const extra = notes.map((item, i) => `<p class="hint"${i === 0 ? ' id="pay-leftover"' : ''}>${esc(item.text)}</p>`).join('');
    const pendingNote = plan.pendingLeft > 0 ? `<p class="hint">Sobra ${esc(formatARS(plan.pendingLeft))} de transfiere después: no queda como saldo porque todavía no se cobró.</p>` : '';
    const unusedCredit = plan.creditLeft > 0 ? `<p class="hint">Sobra ${esc(formatARS(plan.creditLeft))} de crédito: no se descuenta.</p>` : '';
    preview.hidden = false;
    preview.innerHTML = `${step}<ul class="pay-split-preview">${lines}</ul>${extra}${pendingNote}${unusedCredit}`;
  };
  if (splitBox) {
    splitBox.onchange = () => {
      paintGuestSplit();
      paintOldest();
      paintPromoSplit();
      paintOverpay();
    };
    for (const input of [form.cash, form.transfer, form.pending, form.fromCredit]) {
      input.addEventListener('input', () => { paintGuestSplit(); paintOldest(); paintPromoSplit(); paintOverpay(); });
    }
    paintGuestSplit();
  }
  if (oldestBox) {
    oldestBox.onchange = () => {
      paintGuestSplit();
      paintOldest();
      paintPromoSplit();
      paintOverpay();
    };
    paintOldest();
  }
  // v300d: cambiar quién cobró actualiza el aviso del sobrante (el cobrador del saldo a favor).
  for (const select of [form.cashTo, form.transferTo]) {
    if (select) select.addEventListener('change', () => { paintOldest(); paintOverpay(); });
  }
  paintPromoSplit();
  paintOverpay();
  // v353: si las deudas anteriores llegan con la hoja de pago abierta, se repinta solo esa parte.
  // Los montos escritos, las opciones elegidas y el foco quedan como están.
  let payDebtData = debtDataSnapshot();
  const refreshPayFields = app.refreshPaySheet;
  app.refreshPaySheet = () => {
    refreshPayFields();
    if (!form.isConnected || $('#pay-form') !== form || paySaving) return;
    const next = debtDataSnapshot();
    if (sameDebtData(payDebtData, next)) return;
    payDebtData = next;
    refreshPayHints();
    const creditHint = form.querySelector('#pay-credit-hint');
    if (creditHint) {
      const credit = creditBalance(app.credits, creditKeyFor(p, actor().uid), actor().uid);
      const text = 'Sale del saldo a favor con ' + loggedInStaffName() + '. Tiene ' + formatARS(credit) + '.';
      if (creditHint.textContent !== text) creditHint.textContent = text;
    }
  };
  const freeBox = $('#pay-free');
  const paintSpecial = () => {
    const on = specialBox?.checked === true;
    if (on && freeBox?.checked) { freeBox.checked = false; paintFree(); }
    if (specialInput) {
      specialInput.disabled = !on;
      if (!on) specialInput.value = '';
    }
    if (specialHint) specialHint.hidden = !on;
    paintPrices();
    paintPromoSplit();
    paintOverpay();
  };
  const paintFree = () => {
    const on = freeBox?.checked === true;
    if (on && specialBox?.checked) {
      specialBox.checked = false;
      if (specialInput) { specialInput.disabled = true; specialInput.value = ''; }
      if (specialHint) specialHint.hidden = true;
    }
    for (const input of [form.cash, form.transfer, form.pending, form.fromCredit, form.cashTo, form.transferTo, form.pendingTo]) {
      if (!input) continue;
      input.disabled = on;
      if (on && input.tagName === 'INPUT') input.value = '';
    }
    if (on) $('#pay-err').textContent = '';
    paintPrices();
    paintPromoSplit();
    paintOverpay();
  };
  if (freeBox) freeBox.onchange = paintFree;
  if (specialBox) specialBox.onchange = () => {
    paintSpecial();
    if (specialBox.checked && specialInput) setTimeout(() => specialInput.focus(), 0);
  };
  if (specialInput) specialInput.addEventListener('input', () => {
    paintPrices();
    paintPromoSplit();
    paintOverpay();
  });
  if (freeBox?.checked) paintFree();
  const paySubmit = async (e) => {
    e.preventDefault();
    if (freeBox?.checked) {
      const entries = [{ id: p.id, input: { freePlay: true, paid: true, split: true } }];
      const refund = promoRefundAfterFree({ player: p, players: app.players, matches: app.matches, prices: livePrices() });
      if (refund) {
        for (const row of refund.payments) {
          const wasAuto = app.players.find((item) => item.id === row.playerId)?.autoCredit === true;
          entries.push({
            id: row.playerId,
            input: {
              paid: true,
              split: true,
              freePlay: false,
              cash: row.cash,
              transfer: row.transfer,
              pendingTransfer: row.pending,
              fromCredit: row.fromCredit,
              cashTo: row.cash > 0 ? row.cashTo : null,
              transferTo: row.transfer > 0 ? row.transferTo : null,
              transferParts: row.transferParts,
              pendingTo: row.pending > 0 ? row.pendingTo : null,
              creditTo: row.fromCredit > 0 ? row.creditTo : null,
              autoCredit: wasAuto && row.fromCredit > 0,
            },
          });
        }
        for (const id of refund.clearIds || []) {
          if (id === p.id || refund.payments.some((row) => row.playerId === id)) continue;
          const pending = paymentParts(app.players.find((item) => item.id === id)).pending;
          entries.push({
            id,
            input: pending > 0
              ? { paid: true, split: true, freePlay: false, cash: 0, transfer: 0, pendingTransfer: pending, fromCredit: 0, pendingTo: app.players.find((item) => item.id === id)?.pendingTo || null }
              : { paid: false, split: true },
          });
        }
        const beneficiary = promoPayer(p);
        const key = personKey(beneficiary, app.players);
        if (refund.credits.length && !key) { $('#pay-err').textContent = 'No se puede guardar el saldo sin identificar a quien pagó.'; return; }
        const grants = [];
        for (const credit of refund.credits) {
          const found = collectorIdentity(credit.name || actor().name);
          if (!found.uid) { $('#pay-err').textContent = 'No encuentro al organizador que cobró lo que sobra.'; return; }
          grants.push({
            personKey: key,
            organizerUid: found.uid,
            organizerName: found.name,
            name: beneficiary.name,
            delta: credit.amount,
          });
        }
        const job = (async () => {
          const done = [];
          try {
            for (const move of grants) {
              await app.store.adjustCredit({ ...move, reason: 'Sobrante por juega gratis a crédito', match: m, rosterId: beneficiary?.rosterId || '' }, app.who);
              done.push(move);
            }
            await writePaymentsInOrder(entries, (entry) => app.store.setPayment(entry.id, entry.input, app.who));
            for (const credit of grants) {
              await app.store.recordCreditLoad({
                match: null,
                player: { ...beneficiary, creditTo: credit.organizerName },
                amount: credit.delta,
                solo: true,
              });
            }
          } catch (error) {
            for (const move of done) await app.store.adjustCredit({ ...move, delta: roundMoney(-move.delta), reason: 'Reversa por error al guardar' }, app.who);
            throw error;
          }
        })();
        leave(run(job, grants.length ? 'Juega gratis. Lo que sobra quedó como saldo a favor.' : 'Juega gratis'));
        return;
      }
      const delta = creditDelta([p], entries);
      const job = delta
        ? savePaymentsSpendingCredit(entries, 'Juega gratis', creditMoveFor(p, delta))
        : savePayments(entries, 'Juega gratis');
      leave(job);
      return;
    }
    const cash = readMoney(form.cash.value);
    if (!cash.ok) { $('#pay-err').textContent = cash.error; return; }
    const transfer = readMoney(form.transfer.value);
    if (!transfer.ok) { $('#pay-err').textContent = transfer.error; return; }
    const pending = readMoney(form.pending.value);
    if (!pending.ok) { $('#pay-err').textContent = pending.error; return; }
    const fromCredit = readMoney(form.fromCredit.value);
    if (!fromCredit.ok) { $('#pay-err').textContent = fromCredit.error; return; }
    const special = readSpecial();
    if (!special.ok) { $('#pay-err').textContent = special.error; return; }
    const prevSpecial = specialPriceOf(p);
    const specialChanged = special.value !== prevSpecial;
    if (unchangedSavedPayment()) {
      leave(Promise.resolve());
      return;
    }
    if (cash.amount + transfer.amount + pending.amount + fromCredit.amount <= 0) {
      if (specialChanged) {
        const msg = special.value !== null ? `Promo especial guardada (${formatARS(special.value)})` : 'Promo especial quitada';
        leave(run(app.store.setSpecialPrice(p.id, special.value, app.who), msg));
        return;
      }
      $('#pay-err').textContent = 'Poné un monto.';
      return;
    }
    const keepTransferParts = roundMoney(transfer.amount) === parts.transfer && Array.isArray(p.transferParts) && p.transferParts.length > 1 && p.transferParts.every((part) => String(part?.to || '').trim());
    if (cash.amount > 0 && !String(form.cashTo.value || '').trim()) { $('#pay-err').textContent = 'Elegí quién cobró el efectivo.'; return; }
    if (transfer.amount > 0 && !keepTransferParts && !String(form.transferTo.value || '').trim()) { $('#pay-err').textContent = 'Elegí quién cobró la transferencia.'; return; }
    const creditTo = loggedInStaffName();
    const named = (raw) => {
      const text = String(raw || '').trim();
      if (!text) return '';
      return collectorIdentity(text).name || text;
    };
    const payInput = (part) => ({
      paid: true,
      split: true,
      freePlay: false,
      cash: part.cash,
      transfer: part.transfer,
      pendingTransfer: part.pending,
      fromCredit: part.credit,
      cashTo: part.cash > 0 ? named(form.cashTo.value) : null,
      transferTo: part.transfer > 0 ? named(form.transferTo.value) : null,
      pendingTo: part.pending > 0 ? named(form.pendingTo.value) : null,
      creditTo: part.credit > 0 ? creditTo : null,
    });
    const attachSpecial = (entries) => {
      if (!specialChanged) return entries;
      const hit = entries.find((entry) => entry.id === p.id);
      if (hit) hit.input = { ...hit.input, specialPrice: special.value };
      return entries;
    };
    // v347: Guardar atómico escribe los pagos; la Promo especial se guarda aparte después,
    // en cualquier camino de este formulario (también si el pago quedó repartido en otro partido).
    const applyFormPaySave = async (entries, credits) => {
      if (!specialChanged) return applyPaySave(entries, credits);
      await applyPaySave(entries, credits);
      await app.store.setSpecialPrice(p.id, special.value, app.who);
    };
    const saveFormPayments = (entries, okMsg) => (specialChanged ? run(applyFormPaySave(entries, []), okMsg) : savePayments(entries, okMsg));
    const saveFormPaymentsSpendingCredit = (entries, okMsg, creditMove) => (specialChanged
      ? run(applyFormPaySave(entries, creditMove), okMsg)
      : savePaymentsSpendingCredit(entries, okMsg, creditMove));
    const finishPay = (entries, people, okMsg) => {
      attachSpecial(entries);
      const delta = creditDelta(people, entries);
      if (delta < 0 && roundMoney(-delta) > creditBalance(app.credits, creditKeyFor(p, actor().uid), actor().uid)) {
        $('#pay-err').textContent = 'No alcanza el saldo a favor.';
        return;
      }
      if (delta && !personKey(p, app.players)) {
        $('#pay-err').textContent = 'No se puede descontar el crédito sin identificar al jugador.';
        return;
      }
      const job = delta
        ? saveFormPaymentsSpendingCredit(entries, okMsg, creditMoveFor(p, delta))
        : saveFormPayments(entries, okMsg);
      leave(job);
    };
    if (bothOn()) {
      const both = combinedPlan();
      if (!both) { $('#pay-err').textContent = 'Revisá los montos.'; return; }
      const oldRows = both.old.rows;
      const splitPlan = both.split;
      const splitRows = (splitPlan?.rows || []).filter((row) => row.cash + row.transfer + row.pending + row.credit > 0);
      if (!oldRows.length && !splitRows.length) { $('#pay-err').textContent = 'Con ese monto no se cubre ninguna deuda.'; return; }
      const entries = oldRows.map((row) => {
        const prev = paymentParts(row.player);
        const { cash, transfer, credit: creditAmt, pending: pendingAmt } = partsAfterOldDebt(prev, { ...row, keepPending: otherPending(row.player) });
        const keepParts = row.transfer === 0 && Array.isArray(row.player.transferParts) && row.player.transferParts.length > 1;
        return {
          id: row.player.id,
          input: {
            ...payInput({ cash, transfer, pending: pendingAmt, credit: creditAmt }),
            cashTo: cash > 0 ? named(row.cash > 0 ? form.cashTo.value : (row.player.cashTo || form.cashTo.value)) : null,
            transferTo: transfer > 0 ? named(row.transfer > 0 ? form.transferTo.value : (row.player.transferTo || form.transferTo.value)) : null,
            pendingTo: pendingAmt > 0 ? named(row.pending > 0 ? form.pendingTo.value : (row.player.pendingTo || form.pendingTo.value)) : null,
            creditTo: creditAmt > 0 ? creditTo : null,
            transferParts: keepParts ? row.player.transferParts : null,
          },
        };
      });
      for (const row of splitRows) {
        const targets = row.matches?.length ? row.matches : [{ player: row.person, cash: row.cash, transfer: row.transfer, pending: row.pending, credit: row.credit }];
        for (const share of targets) {
          if (!(share.cash + share.transfer + share.pending + share.credit > 0)) continue;
          if (entries.some((entry) => entry.id === share.player.id)) continue;
          entries.push({ id: share.player.id, input: payInput(share) });
        }
      }
      if (!entries.length) { $('#pay-err').textContent = 'Con ese monto no se cubre ninguna deuda.'; return; }
      const notes = leftoverNotes(splitPlan);
      const grants = [];
      for (const item of notes) {
        const found = creditRecipient(p, m);
        if (!found.uid) { $('#pay-err').textContent = 'No encuentro al organizador que anotó al jugador para dejarle lo que sobra.'; return; }
        grants.push({
          personKey: creditKeyFor(p, found.uid),
          organizerUid: found.uid,
          organizerName: found.name,
          name: p.name,
          delta: item.amount,
        });
      }
      const people = entries.map((entry) => app.players.find((item) => item.id === entry.id)).filter(Boolean);
      const summary = [settlementSummary(oldRows), splitRows.length ? 'Pago dividido' : ''].filter(Boolean).join('. ');
      if (grants.length) {
        if (grants.some((grant) => !grant.personKey)) {
          $('#pay-err').textContent = 'No se puede guardar el saldo sin identificar al jugador.';
          return;
        }
        const extra = roundMoney(notes.reduce((sum, item) => sum + item.amount, 0));
        const bits = notes.map((item) => `${formatARS(item.amount)} quedan como saldo a favor con ${item.name}`).join(' y ');
        const ask = document.createElement('div');
        ask.id = 'pay-over-ask';
        ask.innerHTML = `<p class="hint">${esc(`Paga ${formatARS(extra)} de más. ¿Guardar y ${bits}?`)}</p><div class="sheet-actions"><button type="button" class="btn" id="pay-over-no">Cancelar</button><button type="button" class="btn primary" id="pay-over-yes">Sí</button></div>`;
        const dock = form.querySelector(':scope > .sheet-actions');
        if (dock) form.insertBefore(ask, dock);
        else form.appendChild(ask);
        const overInfo = $('#pay-over');
        const infoWasHidden = overInfo ? overInfo.hidden : true;
        if (dock) dock.hidden = true;
        if (overInfo) overInfo.hidden = true;
        const yes = await new Promise((resolve) => {
          const done = (ok) => {
            form.removeEventListener('input', onEdit, true);
            form.removeEventListener('change', onEdit, true);
            ask.remove();
            if (dock) dock.hidden = false;
            if (overInfo && !ok) overInfo.hidden = infoWasHidden;
            resolve(ok);
          };
          const onEdit = (event) => { if (event.target !== ask && !ask.contains(event.target)) done(false); };
          form.addEventListener('input', onEdit, true);
          form.addEventListener('change', onEdit, true);
          $('#pay-over-yes').onclick = () => done(true);
          $('#pay-over-no').onclick = () => done(false);
        });
        if (!yes) return;
      }
      const delta = creditDelta(people, entries);
      if (delta < 0 && roundMoney(-delta) > creditBalance(app.credits, creditKeyFor(p, actor().uid), actor().uid)) {
        $('#pay-err').textContent = 'No alcanza el saldo a favor.';
        return;
      }
      if ((delta || grants.length) && !personKey(p, app.players)) {
        $('#pay-err').textContent = 'No se puede descontar el crédito sin identificar al jugador.';
        return;
      }
      const moves = mergeCreditMoves([...(delta ? [creditMoveFor(p, delta)] : []), ...grants]);
      const msg = [summary, ...notes.map((item) => item.text)].filter(Boolean).join('. ').replace(/\.\./g, '.');
      if (grants.length) {
        const job = (async () => {
          await applyFormPaySave(entries, moves);
          for (const grant of grants) {
            await app.store.recordCreditLoad({ match: null, player: { ...p, creditTo: grant.organizerName }, amount: grant.delta, solo: true });
          }
        })();
        leave(run(job, msg));
        return;
      }
      const job = moves.length ? saveFormPaymentsSpendingCredit(entries, msg, moves) : saveFormPayments(entries, msg);
      leave(job);
      return;
    }
    if (oldestBox?.checked && debtsOf().length >= 2) {
      const plan = oldestPlan();
      const rows = plan?.rows || [];
      if (!rows.length) { $('#pay-err').textContent = 'Con ese monto no se cubre ninguna deuda.'; return; }
      const entries = rows.map((row) => {
        const prev = paymentParts(row.player);
        // v300: lo que ya «transfiere después» en ese partido baja con lo que se cobra ahora (entero: se limpia; parcial: queda lo que falta).
        const { cash, transfer, credit: creditAmt, pending: pendingAmt } = partsAfterOldDebt(prev, { ...row, keepPending: otherPending(row.player) });
        const keepParts = row.transfer === 0 && Array.isArray(row.player.transferParts) && row.player.transferParts.length > 1;
        return {
          id: row.player.id,
          input: {
            ...payInput({ cash, transfer, pending: pendingAmt, credit: creditAmt }),
            cashTo: cash > 0 ? named(row.cash > 0 ? form.cashTo.value : (row.player.cashTo || form.cashTo.value)) : null,
            transferTo: transfer > 0 ? named(row.transfer > 0 ? form.transferTo.value : (row.player.transferTo || form.transferTo.value)) : null,
            pendingTo: pendingAmt > 0 ? named(row.pending > 0 ? form.pendingTo.value : (row.player.pendingTo || form.pendingTo.value)) : null,
            creditTo: creditAmt > 0 ? creditTo : null,
            transferParts: keepParts ? row.player.transferParts : null,
          },
        };
      });
      const summary = settlementSummary(rows);
      // v300d: el sobrante (efectivo y transferencia) queda como saldo a favor, con la misma confirmación del sobrante.
      const notes = oldestLeftoverNotes(plan);
      const grants = [];
      for (const item of notes) {
        const found = creditRecipient(p, m);
        if (!found.uid) { $('#pay-err').textContent = 'No encuentro al organizador que anotó al jugador para dejarle lo que sobra.'; return; }
        grants.push({
          personKey: creditKeyFor(p, found.uid),
          organizerUid: found.uid,
          organizerName: found.name,
          name: p.name,
          delta: item.amount,
        });
      }
      if (grants.length) {
        if (grants.some((grant) => !grant.personKey)) {
          $('#pay-err').textContent = 'No se puede guardar el saldo sin identificar al jugador.';
          return;
        }
        const extra = roundMoney(notes.reduce((sum, item) => sum + item.amount, 0));
        const bits = notes.map((item) => `${formatARS(item.amount)} quedan como saldo a favor con ${item.name}`).join(' y ');
        const ask = document.createElement('div');
        ask.id = 'pay-over-ask';
        ask.innerHTML = `<p class="hint">${esc(`Paga ${formatARS(extra)} de más. ¿Guardar y ${bits}?`)}</p><div class="sheet-actions"><button type="button" class="btn" id="pay-over-no">Cancelar</button><button type="button" class="btn primary" id="pay-over-yes">Sí</button></div>`;
        const dock = form.querySelector(':scope > .sheet-actions');
        if (dock) form.insertBefore(ask, dock);
        else form.appendChild(ask);
        // Igual que en v300b: se ocultan el texto informativo repetido y los botones de abajo mientras se confirma.
        const overInfo = $('#pay-over');
        const infoWasHidden = overInfo ? overInfo.hidden : true;
        if (dock) dock.hidden = true;
        if (overInfo) overInfo.hidden = true;
        const yes = await new Promise((resolve) => {
          const done = (ok) => {
            form.removeEventListener('input', onEdit, true);
            form.removeEventListener('change', onEdit, true);
            ask.remove();
            if (dock) dock.hidden = false;
            if (overInfo && !ok) overInfo.hidden = infoWasHidden;
            resolve(ok);
          };
          const onEdit = (event) => { if (event.target !== ask && !ask.contains(event.target)) done(false); };
          form.addEventListener('input', onEdit, true);
          form.addEventListener('change', onEdit, true);
          $('#pay-over-yes').onclick = () => done(true);
          $('#pay-over-no').onclick = () => done(false);
        });
        if (!yes) return;
        const people = rows.map((row) => row.player);
        const delta = creditDelta(people, entries);
        if (delta < 0 && roundMoney(-delta) > creditBalance(app.credits, creditKeyFor(p, actor().uid), actor().uid)) {
          $('#pay-err').textContent = 'No alcanza el saldo a favor.';
          return;
        }
        if (delta && !personKey(p, app.players)) {
          $('#pay-err').textContent = 'No se puede descontar el crédito sin identificar al jugador.';
          return;
        }
        const moves = mergeCreditMoves([...(delta ? [creditMoveFor(p, delta)] : []), ...grants]);
        const job = (async () => {
          await applyFormPaySave(entries, moves);
          for (const grant of grants) {
            await app.store.recordCreditLoad({ match: null, player: { ...p, creditTo: grant.organizerName }, amount: grant.delta, solo: true });
          }
        })();
        leave(run(job, `${summary}. ${notes.map((item) => item.text).join(' ')}`.trim()));
        return;
      }
      finishPay(entries, rows.map((row) => row.player), `${summary}.`.trim());
      return;
    }
    if (splitBox?.checked && guestsOf(m.id, p.id).length) {
      const plan = guestSplit();
      const rows = (plan?.rows || []).filter((row) => row.cash + row.transfer + row.pending + row.credit > 0);
      if (!rows.length) { $('#pay-err').textContent = 'Con ese monto no le toca a nadie.'; return; }
      const entries = [];
      for (const row of rows) {
        const targets = row.matches?.length ? row.matches : [{ player: row.person, cash: row.cash, transfer: row.transfer, pending: row.pending, credit: row.credit }];
        for (const share of targets) {
          if (!(share.cash + share.transfer + share.pending + share.credit > 0)) continue;
          entries.push({ id: share.player.id, input: payInput(share) });
        }
      }
      if (!entries.length) { $('#pay-err').textContent = 'Con ese monto no le toca a nadie.'; return; }
      const notes = leftoverNotes(plan);
      const grants = [];
      for (const item of notes) {
        const found = creditRecipient(p, m);
        if (!found.uid) { $('#pay-err').textContent = 'No encuentro al organizador que anotó al jugador para dejarle lo que sobra.'; return; }
        grants.push({
          personKey: creditKeyFor(p, found.uid),
          organizerUid: found.uid,
          organizerName: found.name,
          name: p.name,
          delta: item.amount,
        });
      }
      const touched = entries.map((entry) => app.players.find((item) => item.id === entry.id)).filter(Boolean);
      const moves = mergeCreditMoves([creditMoveFor(p, creditDelta(touched, entries)), ...grants]);
      const mine = moves.find((move) => move.organizerUid === actor().uid);
      if (mine && mine.delta < 0 && roundMoney(-mine.delta) > creditBalance(app.credits, creditKeyFor(p, actor().uid), actor().uid)) {
        $('#pay-err').textContent = 'No alcanza el saldo a favor.';
        return;
      }
      if (moves.some((move) => !move.personKey)) {
        $('#pay-err').textContent = 'No se puede guardar el saldo sin identificar al jugador.';
        return;
      }
      const msg = ['Pago dividido', ...notes.map((item) => item.text)].filter(Boolean).join(' ');
      attachSpecial(entries);
      const job = moves.length ? saveFormPaymentsSpendingCredit(entries, msg, moves) : saveFormPayments(entries, msg);
      leave(job);
      return;
    }
    const planned = paymentPlan();
    if (!planned) { $('#pay-err').textContent = 'Revisá los montos.'; return; }
    const note = overpayText(planned);
    if (note.extra > 0) {
      const ask = document.createElement('div');
      ask.id = 'pay-over-ask';
      ask.innerHTML = `<p class="hint">${esc(note.confirm)}</p><div class="sheet-actions"><button type="button" class="btn" id="pay-over-no">Cancelar</button><button type="button" class="btn primary" id="pay-over-yes">Sí</button></div>`;
      const dock = form.querySelector(':scope > .sheet-actions');
      if (dock) form.insertBefore(ask, dock);
      else form.appendChild(ask);
      // v300b: mientras se confirma el sobrante se ocultan el texto informativo repetido y los botones Cancelar/Guardar de abajo.
      const overDock = form.querySelector(':scope > .sheet-actions');
      const overInfo = $('#pay-over');
      const infoWasHidden = overInfo ? overInfo.hidden : true;
      if (overDock) overDock.hidden = true;
      if (overInfo) overInfo.hidden = true;
      const yes = await new Promise((resolve) => {
        const done = (ok) => {
          form.removeEventListener('input', onEdit, true);
          form.removeEventListener('change', onEdit, true);
          ask.remove();
          if (overDock) overDock.hidden = false;
          // Al cancelar (o al cambiar un campo) vuelven el texto informativo y los botones.
          if (overInfo && !ok) overInfo.hidden = infoWasHidden;
          resolve(ok);
        };
        const onEdit = (event) => { if (event.target !== ask && !ask.contains(event.target)) done(false); };
        form.addEventListener('input', onEdit, true);
        form.addEventListener('change', onEdit, true);
        $('#pay-over-yes').onclick = () => done(true);
        $('#pay-over-no').onclick = () => done(false);
      });
      if (!yes) return;
    }
    const entries = [];
    const grants = [];
    const debtAdds = [];
    for (const row of planned) {
      const used = row.applied?.used || [];
      let cashSum = 0; let cashTo = '';
      let transferSum = 0; const transferBits = [];
      let creditSum = 0; let creditTo = '';
      for (const slice of used) {
        if (slice.kind === 'cash') { cashSum = roundMoney(cashSum + slice.amount); cashTo = cashTo || slice.name; }
        else if (slice.kind === 'transfer') {
          transferSum = roundMoney(transferSum + slice.amount);
          // v299: el mismo cobrador (lo que ya estaba más lo nuevo) es una sola parte.
          const same = transferBits.find((bit) => sameCollector(bit.to, slice.name));
          if (same) same.amount = roundMoney(same.amount + slice.amount);
          else transferBits.push({ to: slice.name, amount: slice.amount });
        }
        else { creditSum = roundMoney(creditSum + slice.amount); creditTo = creditTo || slice.name; }
      }
      creditSum = roundMoney(creditSum + (row.fromCredit || 0));
      if (creditSum > 0 && !creditTo) {
        // v299: si el crédito no cambió, queda con quien lo había anotado (no pasa a quien guarda ahora).
        const was = paymentParts(row.player);
        creditTo = was.credit > 0 && roundMoney(was.credit) === creditSum && String(row.player.creditTo || '').trim() ? String(row.player.creditTo).trim() : loggedInStaffName();
      }
      const awaiting = (row.pending || []).map((item) => ({
        id: Math.random().toString(36).slice(2, 10),
        kind: item.kind, amount: item.amount, to: item.name, toUid: item.uid, at: Date.now(),
        ...(actor().uid ? { byUid: actor().uid } : {}),
      }));
      const orderedBits = keepPartsOrder(transferBits, row.player, sameCollector);
      const money = cashSum + transferSum + creditSum + (row.pendingTransfer || 0);
      if (money > 0) {
        entries.push({
          id: row.player.id,
          input: {
            ...payInput({ cash: cashSum, transfer: transferSum, pending: row.pendingTransfer || 0, credit: creditSum }),
            cashTo: cashSum > 0 ? named(cashTo) : null,
            transferTo: orderedBits.length === 1 ? named(orderedBits[0].to) : null,
            transferParts: orderedBits.length > 1 ? orderedBits.map((part) => ({ ...part, to: named(part.to) || part.to })) : null,
            creditTo: creditSum > 0 ? named(creditTo) : null,
            pendingTo: row.pendingTransfer > 0 ? named(form.pendingTo.value) : null,
            ...(awaiting.length ? { awaiting } : {}),
          },
        });
      } else if (awaiting.length) {
        entries.push({ id: row.player.id, awaitingOnly: awaiting });
      }
      for (const item of row.applied?.settlements || []) debtAdds.push(item);
      for (const item of row.applied?.credits || []) {
        const found = creditRecipient(row.player, row.match);
        if (!found.uid) { $('#pay-err').textContent = 'No encuentro al organizador que anotó al jugador para dejarle lo que sobra.'; return; }
        grants.push({ personKey: creditKeyFor(p, found.uid), organizerUid: found.uid, organizerName: found.name, name: p.name, delta: item.amount });
      }
    }
    attachSpecial(entries);
    if (!entries.length && !grants.length) { $('#pay-err').textContent = 'Poné un monto.'; return; }
    const people = planned.map((row) => row.player);
    const delta = creditDelta(people, entries);
    if (delta < 0 && roundMoney(-delta) > creditBalance(app.credits, creditKeyFor(p, actor().uid), actor().uid)) {
      $('#pay-err').textContent = 'No alcanza el saldo a favor.';
      return;
    }
    const job = (async () => {
      const debtEntries = [];
      // v300: un partido viejo puede recibir varias partes (efectivo y transferencia): una sola entrada por jugador.
      const byDebt = new Map();
      for (const item of debtAdds) {
        const list = byDebt.get(item.id) || [];
        list.push(item);
        byDebt.set(item.id, list);
      }
      for (const [debtId, items] of byDebt) {
        const who = app.players.find((player) => player.id === debtId);
        if (!who) continue;
        const prev = paymentParts(who);
        let cash = prev.cash; let transfer = prev.transfer; let credit = prev.credit;
        let cashTo = who.cashTo; let transferTo = who.transferTo; let creditTo = who.creditTo;
        let settled = 0;
        for (const item of items) {
          settled = roundMoney(settled + item.amount);
          if (item.kind === 'cash') { cash = roundMoney(cash + item.amount); cashTo = item.name; }
          else if (item.kind === 'transfer') { transfer = roundMoney(transfer + item.amount); transferTo = item.name; }
          else { credit = roundMoney(credit + item.amount); creditTo = item.name; }
        }
        const owedBefore = amountOwed(who, { players: app.players, roster: app.roster, matches: knownMatches(), prices: livePrices(), ...rosterGate() });
        const pending = otherPending(who) ? prev.pending : pendingAfterSettle({ prevPending: prev.pending, owed: owedBefore, settled });
        debtEntries.push({
          id: who.id,
          input: {
            paid: true, split: true, freePlay: false,
            cash, transfer, pendingTransfer: pending, fromCredit: credit,
            cashTo: cash > 0 ? cashTo : null,
            transferTo: transfer > 0 ? transferTo : null,
            pendingTo: pending > 0 ? who.pendingTo : null,
            creditTo: credit > 0 ? creditTo : null,
          },
        });
      }
      const moves = mergeCreditMoves([...(delta ? [creditMoveFor(p, delta)] : []), ...grants]);
      await applyFormPaySave([...entries, ...debtEntries], moves);
      for (const grant of grants) {
        await app.store.recordCreditLoad({ match: null, player: { ...p, creditTo: grant.organizerName }, amount: grant.delta, solo: true });
      }
      for (const row of planned) {
        for (const item of row.pending || []) {
          await app.store.logPlayerPago(row.player.id, { type: 'pago pendiente', method: item.kind === 'transfer' ? 'transferencia' : item.kind === 'credit' ? 'credito' : 'efectivo', amount: item.amount, paidTo: item.name, detail: 'Pendiente de confirmar' });
        }
      }
    })();
    leave(run(job, note.extra > 0 ? 'Pago guardado. Lo que sobra quedó anotado.' : (planned.length > 1 ? 'Promo aplicada' : 'Pago guardado')));
  };
  // v328: se bloquea desde el primer toque (también mientras hay una confirmación abierta) y se libera
  // al terminar, salvo que ya se haya mandado a guardar (ahí lo libera leave cuando termina, si la hoja sigue).
  form.onsubmit = async (e) => {
    if (paySaving) { e.preventDefault(); return; }
    paySaving = true;
    const saveBtn = form.querySelector('button[type="submit"]');
    if (saveBtn) saveBtn.disabled = true;
    try {
      await paySubmit(e);
    } finally {
      if (!paySaving) return;
      // Si ya se mandó a guardar y la hoja sigue abierta (returnTo), sigue bloqueado hasta que termine.
      if (form.dataset.paySent === '1' && back && saveBtn?.isConnected) return;
      paySaving = false;
      if (saveBtn?.isConnected) saveBtn.disabled = false;
    }
  };
}
function roundMoney(n) {
  return Math.round(Number(n) * 100) / 100;
}

function debtSubject(player) {
  if (!player) return null;
  if (player.rosterId) {
    const found = (app.roster || []).find((item) => item.id === player.rosterId);
    if (found) return found;
    return { id: player.rosterId, name: player.name || '', phone: player.phone || '' };
  }
  const phone = canonicalPhone(player.phone || '');
  if (phone) {
    const found = rosterByPhone(app.roster || [], phone);
    if (found) return found;
    return { id: '', name: player.name || '', phone };
  }
  return { id: '', name: player.name || '' };
}

const NICK_HINT = 'Es lo que se ve en la lista del partido y en Equipos.';
const MENU_PANEL = { nick: 'menu-nick', credit: 'menu-credit', debt: 'menu-debt', balance: 'menu-balance', button: 'pm-credit', returnButton: 'pm-credit-return', detailButton: 'pm-credit-detail', available: 'pm-credit-available', err: 'menu-credit-err', stats: 'pm-stats' };
const PROFILE_PANEL = { nick: 'profile-nick', credit: 'profile-credit', debt: 'debt-total', balance: 'profile-balance', button: 'profile-credit-btn', returnButton: 'profile-credit-return', detailButton: 'profile-credit-detail', available: 'profile-credit-available', err: 'profile-credit-err', stats: 'profile-stats' };

function staffActor() {
  return { ...actor(), role: app.role || app.session?.user?.role || '' };
}

/** Claves de saldo: la del jugador del partido, o las de la ficha y sus partidos. */
function creditKeysOf(player, person) {
  const keys = [];
  const add = (key) => {
    const clean = String(key || '').trim();
    if (clean && !keys.includes(clean)) keys.push(clean);
  };
  if (player) for (const key of personKeys(player, app.players, app.roster)) add(key);
  if (person) {
    for (const row of app.players) {
      if (playerMatchesPerson(row, person)) add(personKey(row, app.players));
    }
    const phone = phoneIdentity(person);
    if (phone) add(`p:${phone}`);
    else if (person.id) add(`r:${person.id}`);
    else {
      const name = foldText(person.name);
      if (name) add(`n:${name}`);
    }
  }
  return keys;
}

function creditWriteKey(keys, uid) {
  for (const key of keys) {
    if (creditBalance(app.credits, key, uid) > 0) return key;
  }
  return keys[0] || '';
}

function panelNickState(player, person) {
  if (player) {
    const editable = canWritePlayer(player, staffActor()) || !!(person && canEditRosterNick(person, staffActor()));
    return { value: nickOf(player, app.roster), editable };
  }
  let value = cleanShortName(person?.shortName);
  if (!value && person) {
    const linked = app.players.find((item) => playerMatchesPerson(item, person));
    if (linked) value = nickOf(linked, app.roster);
  }
  return { value, editable: !!(person && canEditRosterNick(person, staffActor())) };
}

function panelRosterPerson(player, person) {
  if (person?.id) {
    const found = (app.roster || []).find((row) => row.id === person.id);
    if (found) return found;
  }
  if (!player) return null;
  const subject = debtSubject(player);
  if (!subject?.id) return null;
  return (app.roster || []).find((row) => row.id === subject.id) || null;
}

function playerNotesMarkup(person) {
  if (!person) {
    return `<section class="profile-block panel-player-notes"><h2>Notas del jugador</h2><p class="hint">Solo la ves vos.</p><p class="empty-wait">Sin ficha en Jugadores.</p></section>`;
  }
  const own = Boolean(actor()?.uid);
  const text = (app.rosterPlayerNotes && app.rosterPlayerNotes[person.id]) || '';
  const body = text
    ? `<article class="pnote player-note">
        <p>${esc(text)}</p>
        <div class="row">
          <button type="button" class="btn" data-player-note-edit${own ? '' : ' disabled'}>Editar</button>
          <button type="button" class="btn danger" data-player-note-del${own ? '' : ' disabled'}>Borrar</button>
        </div>
      </article>`
    : '<p class="empty-wait">Sin notas.</p>';
  const add = text ? '' : `<button type="button" class="btn block" id="btn-add-player-note"${own ? '' : ' disabled'}>Agregar nota</button>`;
  return `<section class="profile-block panel-player-notes"><h2>Notas del jugador</h2><p class="hint">Solo la ves vos.</p>${body}${add}</section>`;
}

function notesMarkup(person) {
  const playerBlock = playerNotesMarkup(person);
  if (!person) {
    return `${playerBlock}<section class="profile-block panel-notes"><h2>Notas de partido</h2><p class="empty-wait">Sin ficha en Jugadores.</p></section>`;
  }
  const own = canEditRoster(person, actor());
  const notes = sortedNotes((app.rosterNotes && app.rosterNotes[person.id]) || []);
  const list = notes.length ? notes.map((note) => `
    <article class="pnote" data-note="${esc(note.id)}">
      <div class="when">${esc(noteWhen(note, knownMatches()) || 'Partido')}</div>
      <p>${esc(note.text)}</p>
      <div class="row">
        <button type="button" class="btn" data-note-edit="${esc(note.id)}"${own ? '' : ' disabled'}>Editar</button>
        <button type="button" class="btn danger" data-note-del="${esc(note.id)}"${own ? '' : ' disabled'}>Borrar</button>
      </div>
    </article>`).join('') : '<p class="empty-wait">Sin notas.</p>';
  return `${playerBlock}<section class="profile-block panel-notes"><h2>Notas de partido</h2><div id="notes">${list}</div><button type="button" class="btn block" id="btn-add-note"${own ? '' : ' disabled'}>Agregar nota</button></section>`;
}

function reopenPlayerMenu(player) {
  if (!player) return;
  const fresh = app.players.find((row) => row.id === player.id) || player;
  const match = knownMatches().find((item) => item.id === fresh.matchId) || null;
  openPlayerMenu(match, fresh);
}

function statsPlayerHash(id) {
  return id ? `#/estadisticas/jugador/${encodeURIComponent(id)}` : '#/estadisticas/jugador';
}

/** Las líneas rojas de deuda, una por partido; tocar una abre el pago de ese partido (como en el perfil). */
function debtRowsHtml(debt, listId) {
  if (!debt?.rows?.length) return '';
  return `<ul class="ledger-list" id="${listId}">${debt.rows.map((row) => {
    const match = knownMatches().find((item) => item.id === row.matchId);
    const who = app.players.find((item) => item.id === row.playerId);
    const open = !!(match && who && canAdd(match, actor().uid));
    if (!open) return `<li>${esc(row.text)}</li>`;
    return `<li><button type="button" class="debt-jump" data-debt-player="${esc(row.playerId)}" data-debt-match="${esc(row.matchId)}">${esc(row.text)}</button></li>`;
  }).join('')}</ul>`;
}

/**
 * v299b: la deuda del jugador al pie de su TARJETA en la lista del partido. Es el mismo cálculo y las mismas
 * líneas rojas del perfil («Debe en total» y una línea por partido), pero solo con partidos de días ANTERIORES
 * al que se está viendo (no ese ni otro del mismo día) y solo lo que el jugador le debe al organizador que mira.
 * Se calcula una sola vez por pintado de la lista (un mapa por persona) y cada tarjeta lo consulta: sin consultas
 * extra. Tocar una línea abre ESE partido (la tarjeta ya tiene el botón $ para el pago).
 */
function previousDebtIndexFor(match) {
  const me = staffActor();
  if (!match?.date || !me.uid) return null;
  try {
    return previousDebtIndex({
      players: app.players, roster: app.roster,
      matches: knownMatches(),
      prices: livePrices(),
      organizer: me,
      beforeDate: match.date,
      ...rosterGate(),
    });
  } catch (error) { console.error(error); return null; }
}

function previousDebtCardHtml(player, index) {
  if (!player || !index) return '';
  const debt = previousDebtFor(index, player, app.players, app.roster);
  if (!debt || !(debt.total > 0)) return '';
  const rows = debt.rows.map((row) => `<li><a class="debt-jump" href="#/partido/${encodeURIComponent(row.matchId)}" data-debt-go="${esc(row.matchId)}">${esc(row.text)}</a></li>`).join('');
  return `<div class="card-prev-debt" data-prev-debt="${esc(player.id)}"><div class="debt-stack"><p class="debt-total">${esc(debt.text)}</p><ul class="ledger-list">${rows}</ul></div></div>`;
}

/**
 * Apodo, saldo a favor, deuda, crédito disponible, notas y Ver estadísticas.
 * El mismo bloque en el menú del partido y en el perfil.
 */
function playerPanelPieces(player, person, ids, debtKey, opts = {}) {
  const keys = creditKeysOf(player, person);
  const me = staffActor();
  let credits = [];
  if (!app.creditsError) {
    try {
      credits = creditPanelRows(app.credits, keys, me).filter((row) => !me.uid || row.organizerUid === me.uid);
    } catch (error) { console.error(error); }
  }
  let debt = { total: 0, rows: [], text: '' };
  try {
    debt = playerDebt({
      person: player ? debtSubject(player) : person,
      players: app.players, roster: app.roster,
      matches: knownMatches(),
      prices: livePrices(),
      key: debtKey || '',
      keys: debtKey && player ? personKeys(player, app.players, app.roster) : null,
      organizer: me.uid ? me : null,
      ...rosterGate(),
    });
  } catch (error) { console.error(error); }
  const nick = panelNickState(player, person);
  const nickHtml = `<label class="field nick-field"><span>Nombre corto (o apodo)</span><input id="${ids.nick}" maxlength="40" autocomplete="off" autocapitalize="words" data-cap-words="1" placeholder="Ej: Vini" value="${esc(nick.value)}"${nick.editable ? '' : ' disabled'}>${nickHintHtml(person, staffActor())}</label>`;
  const debtHtml = debt.total > 0 ? `<p class="debt-total" id="${ids.debt}">${esc(debt.text)}</p>` : '';
  const err = app.creditsError ? `<p class="hint" id="${ids.err}">${esc(app.creditsError)}</p>` : '';
  const mine = credits.find((row) => row.organizerUid === me.uid);
  const shownAmount = mine ? mine.amount : 0;
  const organizerName = mine?.organizerName || me.name || '';
  const line = app.creditsError ? '' : `<span class="credit-total credit-available" id="${ids.credit}">${esc(creditAvailableLine({ organizerName, amount: shownAmount }))}</span>`;
  const detailBtn = !app.creditsError && canOfferCredit(me) ? `<button type="button" class="btn credit-detail-btn" id="${ids.detailButton}">Ver detalle</button>` : '';
  const head = (line || detailBtn) ? `<div class="credit-head">${line}${detailBtn}</div>` : '';
  const buttons = canOfferCredit(me) ? `<div class="credit-buttons"><button type="button" class="btn primary" id="${ids.button}">Cargar</button><button type="button" class="btn" id="${ids.returnButton}"${shownAmount > 0 ? '' : ' disabled'}>Devolver</button></div>` : '';
  const button = (head || buttons) ? `<div class="credit-actions">${head}${buttons}</div>` : '';
  const rows = debtRowsHtml(debt, 'debt-list');
  const creditStack = button ? `<div class="credit-stack">${button}</div>` : '';
  const debtStack = (debtHtml || rows) ? `<div class="debt-stack">${debtHtml}${rows}</div>` : '';
  const creditBlock = opts.moneyCards && creditStack ? `<div class="money-card credit-card">${creditStack}</div>` : creditStack;
  const debtBlock = opts.moneyCards && debtStack ? `<div class="money-card debt-card">${debtStack}</div>` : debtStack;
  const balance = `<div class="player-balance" id="${ids.balance}">${creditBlock}${debtBlock}</div>`;
  const rosterPerson = panelRosterPerson(player, person);
  const notesHtml = notesMarkup(rosterPerson);
  const statsButton = `<button type="button" class="btn block" id="${ids.stats}">Ver partidos jugados</button>`;
  return { keys, writeKey: creditWriteKey(keys, me.uid), nick, nickHtml, balance, err, button, rows, notesHtml, statsButton, person: rosterPerson, shownAmount, organizerName };
}

function bindPlayerBalance(scope, player, person, ids, panel) {
  const onDebtClick = (event) => {
    const jump = event.target.closest('[data-debt-player]');
    if (!jump) return;
    const match = knownMatches().find((item) => item.id === jump.dataset.debtMatch);
    const who = app.players.find((item) => item.id === jump.dataset.debtPlayer);
    if (!match || !who || !canAdd(match, actor().uid)) return;
    const fromMenu = !!player;
    openPaymentForm(match, who, {
      returnTo: fromMenu
        ? () => {
          const fresh = app.players.find((item) => item.id === player.id) || player;
          const home = knownMatches().find((item) => item.id === fresh.matchId) || null;
          openPlayerMenu(home, fresh);
        }
        : () => closeSheet(),
    });
  };
  const debtList = scope?.querySelector('#debt-list');
  if (debtList) debtList.onclick = onDebtClick;
  const btn = scope?.querySelector(`#${ids.button}`);
  if (btn) btn.onclick = () => openCreditForm({ player, person, panel });
  const back = scope?.querySelector(`#${ids.returnButton}`);
  if (back && !back.disabled) back.onclick = () => openCreditReturnForm({ player, person, panel });
  const detail = scope?.querySelector(`#${ids.detailButton}`);
  if (detail) detail.onclick = () => openCreditHistoryModal({ player, person, panel });
}

function bindPlayerPanel(scope, player, person, ids, panel) {
  const input = scope?.querySelector(`#${ids.nick}`);
  if (input && !input.disabled) {
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') { event.preventDefault(); input.blur(); }
    });
    input.addEventListener('change', () => {
      const nick = cleanShortName(input.value);
      const before = player ? nickOf(player, app.roster) : cleanShortName(person?.shortName);
      if (nick === before) return;
      const job = player
        ? saveNick(player, nick, player.rosterId || '')
        : app.store.setRosterNick(person.id, nick);
      Promise.resolve(job).then(() => toast('Apodo actualizado')).catch((error) => {
        input.value = before;
        if (isRosterDenied(error)) showError(ROSTER_NICK_DENIED);
        else toast(saveErrorText(error, 'No se pudo guardar: ' + (error?.code || error?.message || error)));
      });
    });
  }
  bindPlayerBalance(scope, player, person, ids, panel);
  const statsBtn = scope?.querySelector(`#${ids.stats}`);
  if (statsBtn) statsBtn.onclick = () => {
    closeSheet();
    location.hash = statsPlayerHash(panel.person?.id || '');
  };
  bindPlayerNotes(scope, player, panel.person);
}

function bindPlayerGeneralNote(scope, player, person) {
  if (!person || !actor()?.uid) return;
  const add = scope?.querySelector('#btn-add-player-note');
  if (add && !add.disabled) add.onclick = () => openPlayerNoteForm(person, player);
  const edit = scope?.querySelector('[data-player-note-edit]');
  if (edit && !edit.disabled) edit.onclick = () => openPlayerNoteForm(person, player);
  const del = scope?.querySelector('[data-player-note-del]');
  if (del && !del.disabled) del.onclick = async () => {
    if (!(await askConfirm('¿Borrar esta nota?', { danger: true }))) return;
    savePlayerNote(person.id, '', () => {
      if (player && sheet.open) reopenPlayerMenu(player);
    });
  };
}

function bindPlayerNotes(scope, player, person) {
  bindPlayerGeneralNote(scope, player, person);
  if (!person || !canEditRoster(person, actor())) return;
  const add = scope?.querySelector('#btn-add-note');
  if (add && !add.disabled) add.onclick = () => openNoteForm(person, null, player);
  const notes = scope?.querySelector('#notes');
  if (!notes) return;
  notes.onclick = async (e) => {
    const edit = e.target.closest('[data-note-edit]');
    const mine = (app.rosterNotes && app.rosterNotes[person.id]) || [];
    if (edit) return openNoteForm(person, mine.find((n) => n.id === edit.dataset.noteEdit), player);
    const del = e.target.closest('[data-note-del]');
    if (!del) return;
    const note = mine.find((n) => n.id === del.dataset.noteDel);
    if (!note || !(await askConfirm('¿Borrar esta nota?', { danger: true }))) return;
    saveProfile(person.id, { notes: mine.filter((n) => n.id !== note.id) }, () => {
      if (player && sheet.open) reopenPlayerMenu(player);
    });
  };
}

/** Deudas de esta persona con el organizador logueado, de la más vieja a la más nueva. */
function creditDebtsFor(player, person) {
  const me = staffActor();
  const keys = new Set(creditKeysOf(player, person));
  const rows = [];
  for (const other of app.players) {
    // v329: tras la compensación, lo de «Transfiere después» es de quien lo va a cobrar.
    const owed = debtOwedTo(other, me, knownMatches().find((item) => item.id === other.matchId), amountOwed(other, { players: app.players, roster: app.roster, matches: knownMatches(), prices: livePrices(), ...rosterGate() }), compensatedDateSet());
    if (!(owed > 0)) continue;
    if (!sharePersonKey(personKeys(other, app.players, app.roster), [...keys])) continue;
    const match = knownMatches().find((item) => item.id === other.matchId);
    if (!match || match.cancelled === true) continue;
    rows.push({
      id: other.id,
      player: other,
      date: match.date || '',
      time: match.time || '',
      owed,
      label: [numericDate(match.date), shortHour(match.time)].filter(Boolean).join(' '),
    });
  }
  rows.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || String(a.id).localeCompare(String(b.id)));
  return rows;
}

/** El crédito se suma a lo ya cobrado. El cobrador del crédito es quien está logueado. */
function creditPaymentInput(player, addCredit, creditTo) {
  const prev = paymentParts(player);
  const cash = prev.cash;
  const transfer = prev.transfer;
  const pending = prev.pending;
  const credit = roundMoney(prev.credit + addCredit);
  const keepParts = Array.isArray(player.transferParts) && player.transferParts.length > 1;
  return {
    paid: true,
    split: true,
    freePlay: false,
    cash,
    transfer,
    pendingTransfer: pending,
    fromCredit: credit,
    cashTo: cash > 0 ? (player.cashTo || player.receivedBy || null) : null,
    transferTo: transfer > 0 && !keepParts ? (player.transferTo || player.receivedBy || null) : null,
    pendingTo: pending > 0 ? (player.pendingTo || player.paidUpdatedBy || null) : null,
    creditTo: credit > 0 ? creditTo : null,
    ...(keepParts ? { transferParts: player.transferParts } : {}),
  };
}

function creditPreviewHtml(plan, who) {
  if (!plan?.ok) return '';
  const name = String(who || '').trim();
  const leftLine = (amount) => name
    ? `Queda como crédito con ${name}: ${formatARS(amount)}.`
    : `Queda como crédito: ${formatARS(amount)}.`;
  const noneLine = name ? `No queda crédito con ${name}.` : 'No queda crédito.';
  if (!plan.rows.length) {
    return `<p class="hint" id="credit-preview">No tiene deudas con vos. ${esc(leftLine(plan.leftover))}</p>`;
  }
  const lines = plan.rows.map((row) => `<li><span>${esc(row.label)}</span><b>${esc(formatARS(row.credit))}</b></li>`).join('');
  const left = plan.leftover > 0
    ? `<p class="hint" id="credit-leftover">${esc(leftLine(plan.leftover))}</p>`
    : `<p class="hint" id="credit-leftover">${esc(noneLine)}</p>`;
  return `<div id="credit-preview"><p class="hint">Primero las deudas más viejas con vos.</p><ul class="pay-split-preview">${lines}</ul>${left}</div>`;
}

function openCreditForm({ player, person, panel }) {
  if (!app.guestPlayer) app.store?.ensureData?.('history');
  const me = actor();
  const key = panel?.writeKey || creditWriteKey(creditKeysOf(player, person), me.uid);
  if (!key) { toast('No se puede cargar crédito sin identificar al jugador.'); return; }
  if (!me.uid) { toast('No se pudo identificar la sesión.'); return; }
  const label = player ? shownName(player) : (cleanShortName(person?.shortName) || person?.name || '');
  const fullName = player?.name || person?.name || '';
  const current = panel?.shownAmount ?? creditBalance(app.credits, key, me.uid);
  const who = me.name || 'vos';
  openSheet(`
    <form id="credit-form" novalidate>
      <h3>Cargar crédito</h3>
      <p class="hint">${esc(label)} · con ${esc(who)}</p>
      <p class="credit-total" id="credit-now">${esc(creditAvailableLine({ organizerName: who, amount: current }))}</p>
      <label class="field"><span>Monto</span><input name="amount" inputmode="decimal" autocomplete="off" placeholder="0" autofocus aria-label="Monto del crédito"></label>
      <div id="credit-plan"></div>
      <p class="hint">Primero cancela las deudas más viejas con ${esc(who)}. Lo que sobra queda como crédito con ${esc(who)}.</p>
      <div class="field"><div class="err" id="credit-err"></div></div>
      <div class="sheet-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary" type="submit">Guardar</button></div>
    </form>`);
  const form = $('#credit-form');
  const paintPlan = () => {
    const box = $('#credit-plan');
    if (!box) return;
    const money = readMoney(form.amount.value);
    if (!money.ok || !(money.amount > 0)) { box.innerHTML = ''; return; }
    const plan = creditAgainstDebts(money.amount, creditDebtsFor(player, person));
    box.innerHTML = plan.ok ? creditPreviewHtml(plan, who) : '';
  };
  form.amount.addEventListener('input', paintPlan);
  // v353: la vista previa del crédito se actualiza si llegan deudas anteriores; el monto escrito queda igual.
  form.refreshDebtData = () => {
    if (form.isConnected) paintPlan();
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    if (app.creditsError) { $('#credit-err').textContent = app.creditsError; return; }
    const money = readMoney(form.amount.value);
    if (!money.ok || !(money.amount > 0)) { $('#credit-err').textContent = money.ok ? 'Poné el monto.' : money.error; return; }
    const plan = creditAgainstDebts(money.amount, creditDebtsFor(player, person));
    if (!plan.ok) { $('#credit-err').textContent = plan.error; return; }
    const creditTo = loggedInStaffName();
    const entries = plan.rows.map((row) => ({
      id: row.id,
      input: creditPaymentInput(row.player, row.credit, creditTo),
    }));
    const summary = creditLoadSummary(plan, who);
    closeSheet();
    const job = (async () => {
      if (entries.length) await writePaymentsInOrder(entries, (entry) => app.store.setPayment(entry.id, entry.input, app.who));
      if (plan.leftover > 0) {
        const loadReason = plan.rows.length > 0 ? 'Carga de crédito (sobrante tras saldar deudas)' : 'Carga de crédito';
        await app.store.adjustCredit({
          personKey: key,
          organizerUid: me.uid,
          organizerName: me.name,
          name: fullName,
          rosterId: person?.id || player?.rosterId || '',
          delta: plan.leftover,
          reason: loadReason,
        }, app.who);
      }
      const pureLoad = plan.rows.length === 0;
      const creditMatch = !pureLoad && player?.matchId ? matchById(player.matchId) : null;
      await app.store.recordCreditLoad({
        match: creditMatch,
        player: { ...(player || {}), name: player?.name || fullName, creditTo },
        amount: money.amount,
        solo: pureLoad,
      });
    })();
    run(job, summary);
  };
}

function openCreditHistoryModal({ player, person, panel }) {
  const me = actor();
  const keys = panel?.keys?.length ? panel.keys : creditKeysOf(player, person);
  if (!me.uid) { toast('No se pudo identificar la sesión.'); return; }
  const label = player ? shownName(player) : (cleanShortName(person?.shortName) || person?.name || '');
  const who = panel?.organizerName || me.name || 'vos';
  const current = panel?.shownAmount ?? keys.reduce((sum, key) => sum + creditBalance(app.credits, key, me.uid), 0);
  openSheet(`
    <div id="credit-history-modal">
      <h3>Detalle de crédito</h3>
      <p class="hint">${esc(label)} · con ${esc(who)}</p>
      <p class="credit-total" id="credit-history-balance">${esc(creditAvailableLine({ organizerName: who, amount: current }))}</p>
      <div class="credit-history-body" id="credit-history-body">
        <div class="loading" id="credit-history-loading">Cargando…</div>
        <ul class="credit-history-list" id="credit-history-list"></ul>
        <p class="hint credit-history-empty" id="credit-history-empty" hidden>Todavía no hay movimientos de crédito registrados.</p>
        <p class="err" id="credit-history-err" hidden></p>
        <button type="button" class="btn block" id="credit-history-more" hidden>Cargar más</button>
      </div>
      <div class="sheet-actions"><button type="button" class="btn primary" data-close>Cerrar</button></div>
    </div>`);
  const listEl = $('#credit-history-list');
  const emptyEl = $('#credit-history-empty');
  const loadEl = $('#credit-history-loading');
  const errEl = $('#credit-history-err');
  const moreBtn = $('#credit-history-more');
  const bodyEl = $('#credit-history-body');
  if (!listEl) return;

  let cursor = null;
  let hasMore = false;
  let loading = false;
  let count = 0;
  let observer = null;

  const renderRow = (row) => {
    const amt = formatCreditHistoryAmount(row.delta);
    const when = formatCreditHistoryDate(row.at);
    const matchInfo = row.matchLabel ? `<div class="credit-history-match">Partido: ${esc(row.matchLabel)}</div>` : '';
    return `<li class="credit-history-row">
      <div class="credit-history-main">
        <div class="credit-history-reason">${esc(row.reason || '')}</div>
        ${matchInfo}
        ${when ? `<div class="credit-history-when">${esc(when)}</div>` : ''}
      </div>
      <div class="credit-history-amount ${amt.positive ? 'pos' : 'neg'}">${esc(amt.text)}</div>
    </li>`;
  };

  const loadPage = async () => {
    if (loading || !listEl.isConnected) return;
    loading = true;
    if (moreBtn) { moreBtn.disabled = true; moreBtn.textContent = 'Cargando…'; }
    if (errEl) { errEl.hidden = true; errEl.textContent = ''; }
    try {
      const res = await (app.store.listCreditHistory
        ? app.store.listCreditHistory({ organizerUid: me.uid, personKeys: keys, limit: CREDIT_HISTORY_PAGE, cursor })
        : Promise.resolve({ items: [], hasMore: false, cursor: null }));
      if (!listEl.isConnected) return;
      if (loadEl) loadEl.hidden = true;
      const items = Array.isArray(res?.items) ? res.items : [];
      if (items.length) {
        listEl.insertAdjacentHTML('beforeend', items.map(renderRow).join(''));
        count += items.length;
      }
      cursor = res?.cursor ?? null;
      hasMore = res?.hasMore === true;
      if (emptyEl) emptyEl.hidden = count > 0;
      if (moreBtn) {
        moreBtn.hidden = !hasMore;
        moreBtn.disabled = false;
        moreBtn.textContent = 'Cargar más';
      }
      if (hasMore && moreBtn && typeof IntersectionObserver === 'function' && !observer) {
        observer = new IntersectionObserver((entries) => {
          if (entries.some((entry) => entry.isIntersecting) && hasMore && !loading) loadPage();
        }, { root: bodyEl || null, rootMargin: '180px' });
        observer.observe(moreBtn);
      }
      if (!hasMore && observer) { observer.disconnect(); observer = null; }
    } catch (error) {
      if (!listEl.isConnected) return;
      if (loadEl) loadEl.hidden = true;
      if (errEl) { errEl.hidden = false; errEl.textContent = loadErrorText(error, error?.message || 'No se pudo cargar el detalle de crédito.'); }
      if (moreBtn) { moreBtn.disabled = false; moreBtn.textContent = 'Cargar más'; }
    } finally {
      loading = false;
    }
  };

  if (moreBtn) moreBtn.onclick = () => loadPage();
  const scrollHost = bodyEl || sheet;
  if (scrollHost) {
    scrollHost.addEventListener('scroll', () => {
      if (!hasMore || loading) return;
      const remain = scrollHost.scrollHeight - (scrollHost.scrollTop + scrollHost.clientHeight);
      if (remain < 200) loadPage();
    }, { passive: true });
  }
  loadPage();
}

function openCreditReturnForm({ player, person, panel }) {
  const me = actor();
  const keys = panel?.keys?.length ? panel.keys : creditKeysOf(player, person);
  const key = panel?.writeKey || creditWriteKey(keys, me.uid);
  if (!key) { toast('No se puede devolver crédito sin identificar al jugador.'); return; }
  if (!me.uid) { toast('No se pudo identificar la sesión.'); return; }
  const label = player ? shownName(player) : (cleanShortName(person?.shortName) || person?.name || '');
  const fullName = player?.name || person?.name || '';
  const current = panel?.shownAmount ?? creditBalance(app.credits, key, me.uid);
  const who = panel?.organizerName || me.name || 'vos';
  openSheet(`
    <form id="return-form" novalidate>
      <h3>Devolver crédito</h3>
      <p class="hint">${esc(label)} · con ${esc(who)}</p>
      <p class="credit-total" id="return-now">${esc(creditAvailableLine({ organizerName: who, amount: current }))}</p>
      <label class="field"><span>Monto a devolver</span><input name="amount" inputmode="decimal" autocomplete="off" placeholder="0" autofocus aria-label="Monto a devolver"></label>
      <div class="field"><div class="err" id="return-err"></div></div>
      <div class="sheet-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary" type="submit" id="return-ok">Confirmar</button></div>
    </form>`);
  const form = $('#return-form');
  const paint = () => {
    const err = $('#return-err');
    const submit = $('#return-ok');
    if (!err || !submit) return;
    if (app.creditsError) { err.textContent = app.creditsError; submit.disabled = true; return; }
    const money = readMoney(form.amount.value);
    if (!money.ok) { err.textContent = money.error; submit.disabled = true; return; }
    const plan = creditReturnPlan(money.amount, current);
    if (!plan.ok) { err.textContent = plan.error; submit.disabled = true; return; }
    err.textContent = '';
    submit.disabled = false;
  };
  form.amount.addEventListener('input', paint);
  paint();
  form.onsubmit = (e) => {
    e.preventDefault();
    paint();
    if ($('#return-ok')?.disabled) return;
    const money = readMoney(form.amount.value);
    const plan = money.ok ? creditReturnPlan(money.amount, current) : money;
    if (!plan.ok) { $('#return-err').textContent = plan.error; return; }
    closeSheet();
    const moves = keys
      .map((personKey) => ({ personKey, have: creditBalance(app.credits, personKey, me.uid) }))
      .filter((row) => row.have > 0);
    const job = (async () => {
      let left = plan.amount;
      for (const row of moves) {
        if (!(left > 0)) break;
        const take = Math.min(row.have, left);
        await app.store.adjustCredit({
          personKey: row.personKey,
          organizerUid: me.uid,
          organizerName: me.name,
          name: fullName,
          rosterId: person?.id || player?.rosterId || '',
          delta: -take,
          reason: 'Devolución de crédito',
        }, app.who);
        left = roundMoney(left - take);
      }
      if (left > 0) throw Object.assign(new Error('No alcanza el saldo a favor.'), { code: 'invalid-credit' });
      await app.store.recordCreditReturn({
        player: { ...(player || {}), name: fullName, creditTo: me.name },
        amount: plan.amount,
      });
    })();
    run(job, `Se devolvió ${formatARS(plan.amount)}.`);
  };
}

function behaviorReason(entry) {
  const reason = entry?.type === 'falta' ? faltaReasonText(entry?.reason) : bajaReasonText(entry?.reason);
  if (entry?.type === 'suspension') return reason ? `Suspendido · ${reason}` : 'Suspendido';
  if (entry?.type === 'lift') return 'Suspensión levantada';
  return reason;
}

function canDeleteBehavior(entry) {
  if (!entry?.id) return false;
  const me = actor();
  return app.role === 'admin' || (!!me.uid && entry.createdByUid === me.uid);
}

function behaviorRow(entry) {
  const showPoints = entry?.type === 'manual' || entry?.type === 'falta' || entry?.type === 'baja';
  const points = showPoints ? formatBehaviorPoints(entry.points) : '';
  const tone = Number(entry?.points) < 0 ? 'down' : 'up';
  const comment = String(entry?.comment || '').trim();
  const trash = canDeleteBehavior(entry)
    ? `<button type="button" class="behavior-del" data-behavior-del="${esc(entry.id)}" aria-label="Borrar esta entrada">${ICON.trash}</button>`
    : '';
  return `<li class="behavior-row">
    <div class="behavior-main"><span>${esc(numericDate(entry?.date) || '')}</span><span>${esc(behaviorReason(entry))}</span>${points ? `<b class="behavior-points ${tone}">${esc(points)}</b>` : ''}<span>${esc(entry?.createdByName || '')}</span>${trash}</div>
    ${comment ? `<p class="behavior-comment">${esc(comment)}</p>` : ''}
  </li>`;
}

function behaviorCard(person) {
  const rosterId = person?.id || '';
  const mine = (app.behavior || []).filter((row) => row.rosterId === rosterId);
  const score = formatBehaviorScore(behaviorScore(mine)).split('/')[0] || '10';
  const timeline = behaviorTimeline({
    rosterId,
    entries: app.behavior,
    suspensions: app.suspensions,
    suspensionHistory: app.suspensionHistory,
    nameOf: organizerLabel,
  });
  const lines = timeline.length ? timeline.map(behaviorRow).join('') : '<li class="behavior-row">Sin movimientos.</li>';
  const own = canEditRoster(person, actor());
  const suspend = suspensionControls(person);
  return {
    ...suspend,
    html: `<section class="profile-block behavior-card" id="comportamiento">
      <div class="behavior-head">
        <h2>Comportamiento</h2>
        <button type="button" class="behavior-chev" id="behavior-history-toggle" aria-expanded="false" aria-label="Ver historial"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
      </div>
      <p class="behavior-avg">Promedio: <b id="behavior-score">${esc(score)}</b> / 10</p>
      ${suspend.html}
      <div id="behavior-more" hidden>
        <ul class="behavior-history" id="behavior-history" hidden>${lines}</ul>
        ${own ? '<button type="button" class="btn" id="behavior-adjust">Ajuste manual</button>' : ''}
      </div>
    </section>`,
  };
}

function bindBehavior(root, person) {
  const card = root?.querySelector('#comportamiento');
  const toggle = root?.querySelector('#behavior-history-toggle');
  const more = root?.querySelector('#behavior-more');
  const list = root?.querySelector('#behavior-history');
  if (toggle && more && list) toggle.onclick = () => {
    const show = more.hidden;
    more.hidden = !show;
    list.hidden = !show;
    card?.classList.toggle('open', show);
    toggle.setAttribute('aria-expanded', show ? 'true' : 'false');
  };
  const adjust = root?.querySelector('#behavior-adjust');
  if (adjust) adjust.onclick = () => openBehaviorForm(person);
  if (list && list.dataset.bound !== '1') {
    list.dataset.bound = '1';
    list.onclick = async (event) => {
      const btn = event.target.closest('[data-behavior-del]');
      if (!btn || btn.disabled) return;
      btn.disabled = true;
      if (!(await askConfirm('¿Borrar esta entrada?', { danger: true }))) {
        btn.disabled = false;
        return;
      }
      try {
        await app.store.deleteBehavior(btn.dataset.behaviorDel);
      } catch (error) {
        btn.disabled = false;
        toast(error?.code === 'permission-denied'
          ? (isAdminUser() ? 'Hay que publicar las reglas de Firestore para borrar una entrada de comportamiento.' : WRITE_GENERIC)
          : saveErrorText(error, error?.message || 'No se pudo borrar.'));
      }
    };
  }
}

function paintPointField(input, signed) {
  if (!input) return;
  if (signed) {
    const raw = String(input.value || '').trim().replace('−', '-').replace('+', '').replace(',', '.');
    const n = Number(raw);
    const sign = !Number.isFinite(n) || n === 0 ? 0 : (String(input.value).trim().startsWith('-') || String(input.value).trim().startsWith('−') ? -1 : 1);
    const value = sign * Math.abs(n);
    input.classList.toggle('down', value < 0);
    input.classList.toggle('up', value > 0);
    return;
  }
  const mark = input.closest('.stepper')?.querySelector('.deduct-applied');
  if (!mark) return;
  const parsed = parseBajaPoints(input.value);
  const points = parsed.ok ? parsed.points : 0;
  mark.textContent = points === 0 ? '' : '−';
  mark.classList.toggle('down', points < 0);
}

function bindPointStepper(scope, input, { signed = false } = {}) {
  const box = input?.closest('.stepper');
  if (!scope || !input || !box || box.dataset.stepper === '1') return;
  box.dataset.stepper = '1';
  const paint = () => paintPointField(input, signed);
  bindTap(box, '[data-step]', (btn) => {
    if (input.disabled) return;
    input.value = stepPointInput(input.value, btn.dataset.step, { signed });
    paint();
  });
  input.addEventListener('input', paint);
  paint();
}

function openBehaviorForm(person) {
  openSheet(`
    <form id="behavior-form" novalidate>
      <h3>Ajuste manual</h3>
      <label class="field"><span>Puntos</span><div class="stepper points-step"><button type="button" class="btn" data-step="-0.5" aria-label="Restar 0,5">−</button><input id="behavior-points" inputmode="decimal" autocomplete="off" placeholder="Ej: −0,5"><button type="button" class="btn" data-step="0.5" aria-label="Sumar 0,5">+</button></div></label>
      <label class="field"><span>Motivo</span><input id="behavior-reason" maxlength="200" autocomplete="off"></label>
      <label class="field"><span>Comentario (opcional)</span><input id="behavior-comment" maxlength="300" autocomplete="off"></label>
      <div class="field"><div class="err" id="behavior-err"></div></div>
      <div class="sheet-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary" type="submit">Guardar</button></div>
    </form>`);
  const form = $('#behavior-form');
  if (!form || !person) return;
  bindPointStepper(form, $('#behavior-points'), { signed: true });
  let savingBehavior = false;
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (savingBehavior) return;
    savingBehavior = true;
    const submit = form.querySelector('button[type=submit]');
    if (submit) submit.disabled = true;
    const err = $('#behavior-err');
    try {
    const parsed = parseBehaviorPoints($('#behavior-points')?.value);
    if (!parsed.ok) { if (err) err.textContent = parsed.error; return; }
    const reason = String($('#behavior-reason')?.value || '').trim();
    if (!reason) { if (err) err.textContent = 'Poné el motivo.'; return; }
      await app.store.addBehavior(person.id, {
        type: 'manual',
        points: parsed.points,
        reason,
        comment: $('#behavior-comment')?.value || '',
      });
      closeSheet();
    } catch (error) {
      if (!err) return;
      if (error?.code === 'permission-denied') err.textContent = 'Hay que publicar las reglas de Firestore para la colección behavior.';
      else if (error?.code === 'edit-locked') err.textContent = EDIT_LOCK_TEXT;
      else err.textContent = error?.message || 'No se pudo guardar.';
    } finally {
      savingBehavior = false;
      if (submit && form.isConnected) submit.disabled = false;
    }
  };
}

function suspensionCard(source) {
  if (source && !source.matchId && rosterHeldBy(source, actor())) return source;
  return heldCard(source);
}

function suspensionControls(source) {
  const card = suspensionCard(source);
  const rosterId = suspensionRosterId(card || source);
  const mine = (app.suspensions || []).find((row) => row.rosterId === rosterId && row.ownerUid === actor().uid) || null;
  const others = activeSuspensions(app.suspensions, rosterId).filter((row) => row.ownerUid !== actor().uid);
  const past = card && mine?.suspended !== true && suspensionHistoryOf(mine, app.suspensionHistory).length;
  const ownBox = card
    ? `<div class="checkline" id="pm-suspended"><input type="checkbox" id="suspend-flag"${mine?.suspended === true ? ' checked' : ''} aria-label="Suspender"><button type="button" class="suspend-label" id="suspend-note">Suspender</button></div>${past ? '<button type="button" class="suspend-label" id="suspend-history">Suspensiones anteriores</button>' : ''}`
    : '';
  const otherBoxes = others.map((row) => `<div class="checkline"><input type="checkbox" checked disabled aria-label="Suspendido por ${esc(organizerLabel(row.ownerUid))}"><button type="button" class="suspend-label" data-suspend-view="${esc(row.ownerUid)}">Suspendido por ${esc(organizerLabel(row.ownerUid))}</button></div>`).join('');
  return { html: `${ownBox}${otherBoxes}`, card, rosterId };
}

function bindSuspensionControls(root, rosterId, card) {
  if (!root || !rosterId) return;
  const suspendFlag = root.querySelector('#suspend-flag');
  const suspendNote = root.querySelector('#suspend-note');
  if (suspendNote) suspendNote.onclick = () => {
    const row = (app.suspensions || []).find((item) => item.rosterId === rosterId && item.ownerUid === actor().uid);
    openSuspensionView(row);
  };
  const suspendHistory = root.querySelector('#suspend-history');
  if (suspendHistory) suspendHistory.onclick = () => {
    const row = (app.suspensions || []).find((item) => item.rosterId === rosterId && item.ownerUid === actor().uid);
    openSuspensionView(row);
  };
  root.querySelectorAll('[data-suspend-view]').forEach((btn) => {
    btn.onclick = () => {
      const row = (app.suspensions || []).find((item) => item.rosterId === rosterId && item.ownerUid === btn.dataset.suspendView);
      openSuspensionView(row);
    };
  });
  if (suspendFlag && card) {
    let ignoreSuspend = false;
    suspendFlag.onchange = async () => {
      if (ignoreSuspend) return;
      if (suspendFlag.checked === true) {
        ignoreSuspend = true;
        suspendFlag.checked = false;
        ignoreSuspend = false;
        openSuspensionNote(card);
        return;
      }
      ignoreSuspend = true;
      suspendFlag.checked = true;
      ignoreSuspend = false;
      openLiftSuspension(card);
    };
  }
}

/**
 * v307 (Punto 3): próximos partidos donde participa este organizador y el jugador está anotado.
 * Separa titulares de lista de espera / «A confirmar» (que se quitan directo sin cartel).
 */
function upcomingOrganizerSignups(card) {
  const uid = actor().uid;
  const titulars = [];
  const nonTitulars = [];
  if (!card || !uid) return { titulars, nonTitulars };
  const upcoming = upcomingMatches(app.matches).filter((match) => canAdd(match, uid));
  const idInfo = rosterIdentity(card);
  for (const match of upcoming) {
    const state = matchSignupState({ ...idInfo, match, players: app.players });
    if (!state?.existing || !state.playerId) continue;
    const player = app.players.find((item) => item.id === state.playerId);
    if (!player || isNoPlay(player)) continue;
    if (player.waiting === true || player.tentative === true) nonTitulars.push({ match, player });
    else titulars.push({ match, player });
  }
  return { titulars, nonTitulars };
}

/**
 * v307 (Punto 3): si al quitar al jugador por suspensión quedó algún monto pagado
 * (efectivo, transferencia o crédito no automático), lo pasa a crédito a favor con este organizador.
 */
function suspendCreditInput(person, match) {
  if (!person) return null;
  const amount = paidAmountToCredit(person);
  if (!(amount > 0)) return null;
  const me = actor();
  if (!me.uid) return null;
  const key = creditKeyFor(person, me.uid) || personKey(person, app.players);
  if (!key) return null;
  return {
    personKey: key,
    organizerUid: me.uid,
    organizerName: me.name || app.who || '',
    name: person.name || '',
    rosterId: person.rosterId || '',
    delta: amount,
    reason: 'Baja por suspensión (pago a crédito)',
    match: match || null,
  };
}

/**
 * v310: baja por suspensión con pago a crédito atómica e idempotente (una sola transacción).
 * Evita acreditar dos veces si se corta la conexión entre el crédito y la baja.
 */
async function suspendRemovePlayerAtomic(match, person) {
  if (!person) return;
  const creditInput = suspendCreditInput(person, match);
  if (typeof app.store?.suspendRemoveWithCredit === 'function') {
    const res = await app.store.suspendRemoveWithCredit(person.id, { match, creditInput, who: app.who });
    if (res?.credited > 0) {
      await app.store.recordCreditLoad({
        match: match || null,
        player: { ...person, creditTo: actor().name || app.who || '' },
        amount: res.credited,
        solo: true,
      });
    }
    return;
  }
  if (creditInput) {
    await app.store.adjustCredit(creditInput, app.who);
    await app.store.recordCreditLoad({
      match: match || null,
      player: { ...person, creditTo: actor().name || app.who || '' },
      amount: creditInput.delta,
      solo: true,
    });
  }
  await app.store.deletePlayer(person.id);
}

async function removePlayerDirectlyForSuspend(match, player) {
  if (!player) return;
  await refundAutoCredit(player);
  const afterAuto = app.players.find((item) => item.id === player.id) || player;
  await unwindPromoPayment(afterAuto);
  const afterPromo = app.players.find((item) => item.id === player.id) || afterAuto;
  await suspendRemovePlayerAtomic(match, afterPromo);
  if (player.waiting !== true) await retargetPromoAfterExit(player);
}

/**
 * v308: tras «Cancelar» en el aviso de suspensión, mostrar «Próximos partidos:» con sus «Quitar».
 * Al cerrarse los diálogos, el navegador (sobre todo en celular) devuelve el foco al check
 * «Suspender» y vuelve a desplazarse hasta él: por eso se saca el foco, se cierra cualquier
 * diálogo que siga abierto y el scroll se repite un par de veces, con un resaltado breve.
 */
function revealPartidosAfterSuspendCancel() {
  if (sheet?.open) closeSheet();
  if (ask?.open) ask.close();
  const active = document.activeElement;
  if (active && active !== document.body && typeof active.blur === 'function') active.blur();
  const go = (smooth) => {
    const sec = $('#partidos');
    if (!sec) return;
    const header = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-h')) || document.querySelector('.topbar')?.offsetHeight || 64;
    let node = sec.parentElement;
    while (node && node !== document.body && node !== document.documentElement) {
      const style = getComputedStyle(node);
      if (/(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 1) {
        node.scrollTop += sec.getBoundingClientRect().top - node.getBoundingClientRect().top - 8;
      }
      node = node.parentElement;
    }
    const top = Math.max(0, Math.round(sec.getBoundingClientRect().top + window.scrollY - header - 8));
    try { window.scrollTo({ top, behavior: smooth ? 'smooth' : 'auto' }); } catch { window.scrollTo(0, top); }
    sec.setAttribute('tabindex', '-1');
    try { sec.focus({ preventScroll: true }); } catch { /* sin foco programático */ }
  };
  const flash = () => {
    const sec = $('#partidos');
    if (!sec) return;
    sec.classList.remove('partidos-flash');
    void sec.offsetWidth;
    sec.classList.add('partidos-flash');
    setTimeout(() => sec.classList.remove('partidos-flash'), 1800);
  };
  requestAnimationFrame(() => {
    go(true);
    flash();
    setTimeout(() => go(false), 180);
    setTimeout(() => go(false), 450);
  });
}

function openSuspensionNote(card) {
  openSheet(`
    <form id="suspend-note-form" novalidate>
      <h3>Suspendido</h3>
      <p class="hint" id="suspend-summary"></p>
      <label class="field"><span>Fecha</span><input type="date" id="suspend-date" value="${esc(todayISO())}"></label>
      <label class="field"><span>Motivo</span><textarea id="suspend-reason" maxlength="300"></textarea></label>
      <div class="field"><div class="err" id="suspend-reason-err"></div></div>
      <div class="sheet-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary" type="submit">Guardar</button></div>
    </form>`);
  const form = $('#suspend-note-form');
  if (!form) return;
  const paint = () => {
    const summary = $('#suspend-summary');
    if (!summary) return;
    const date = numericDate($('#suspend-date')?.value || '');
    const reason = String($('#suspend-reason')?.value || '').replace(/\r\n/g, '\n').trim();
    summary.textContent = [date, reason].filter(Boolean).join(' · ');
  };
  form.addEventListener('input', paint);
  paint();
  form.onsubmit = async (e) => {
    e.preventDefault();
    const text = String($('#suspend-reason')?.value || '').replace(/\r\n/g, '\n').trim();
    const date = String($('#suspend-date')?.value || '').trim();
    const err = $('#suspend-reason-err');
    if (!text) { if (err) err.textContent = 'Poné el motivo.'; return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { if (err) err.textContent = 'Poné la fecha.'; return; }
    const { titulars, nonTitulars } = upcomingOrganizerSignups(card);
    if (!titulars.length) {
      try {
        for (const row of nonTitulars) await removePlayerDirectlyForSuspend(row.match, row.player);
        await app.store.setSuspension(card.id, { note: text, date, suspended: true });
        closeSheet();
      } catch (error) {
        if (err) err.textContent = error?.code === 'edit-locked' ? EDIT_LOCK_TEXT : (error?.message || 'No se pudo guardar.');
      }
      return;
    }
    const ok = await askConfirm(
      'Antes de suspender a este jugador hay que quitarlo de los próximos partidos en los que está anotado.\n\n¿Querés quitarlo de todos los partidos y suspenderlo?',
      { okText: 'Sí', danger: true }
    );
    if (!ok) {
      closeSheet();
      revealPartidosAfterSuspendCancel();
      return;
    }
    closeSheet();
    try {
      for (const row of nonTitulars) {
        const fresh = app.players.find((item) => item.id === row.player.id);
        if (fresh) await removePlayerDirectlyForSuspend(row.match, fresh);
      }
      for (const row of titulars) {
        const fresh = app.players.find((item) => item.id === row.player.id);
        if (!fresh) continue;
        const removed = await removeMatchPlayer(row.match, fresh, { forSuspend: true });
        if (!removed) break;
      }
      const remaining = upcomingOrganizerSignups(card);
      if (remaining.titulars.length > 0) {
        toast('Suspensión cancelada: todavía está anotado en próximos partidos.');
        return;
      }
      for (const row of remaining.nonTitulars) {
        const fresh = app.players.find((item) => item.id === row.player.id);
        if (fresh) await removePlayerDirectlyForSuspend(row.match, fresh);
      }
      await app.store.setSuspension(card.id, { note: text, date, suspended: true });
      toast('Jugador suspendido');
    } catch (error) {
      toast(error?.code === 'edit-locked' ? EDIT_LOCK_TEXT : (error?.message || 'No se pudo completar la suspensión.'));
    }
  };
}

function suspensionHistoryLine(item) {
  const base = `${numericDate(item.date)} · ${item.note} · levantada el ${numericDate(item.lifted)}`;
  return item.liftNote ? `${base} · ${item.liftNote}` : base;
}

function openLiftSuspension(card) {
  openSheet(`
    <form id="lift-form" novalidate>
      <h3>Levantar suspensión</h3>
      <p class="hint">Contá cómo se resolvió. La fecha es hoy.</p>
      <label class="field"><span>Motivo</span><textarea id="lift-reason" maxlength="300"></textarea></label>
      <div class="field"><div class="err" id="lift-err"></div></div>
      <div class="sheet-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary" type="submit">Guardar</button></div>
    </form>`);
  const form = $('#lift-form');
  if (!form) return;
  form.onsubmit = async (e) => {
    e.preventDefault();
    const text = String($('#lift-reason')?.value || '').replace(/\r\n/g, '\n').trim();
    const err = $('#lift-err');
    if (!text) { if (err) err.textContent = 'Poné el motivo.'; return; }
    try {
      await app.store.setSuspended(card.id, false, text);
      closeSheet();
    } catch (error) {
      if (err) err.textContent = error?.code === 'edit-locked' ? EDIT_LOCK_TEXT : (error?.message || 'No se pudo guardar.');
    }
  };
}

function suspensionViewLines(record) {
  const lines = [];
  if (record?.suspended === true) {
    const date = numericDate(record.suspensionDate || '');
    const reason = String(record.suspensionNote || '').trim();
    if (date || reason) lines.push([date, reason].filter(Boolean).join(' · '));
  }
  for (const item of suspensionHistoryOf(record, app.suspensionHistory)) {
    lines.push(suspensionHistoryLine(item));
  }
  return lines;
}

function openSuspensionView(record) {
  const lines = suspensionViewLines(record);
  if (!lines.length) return;
  openSheet(`
    <div id="suspend-view">
      <h3>Suspendido</h3>
      <div id="suspend-history">${lines.map((line, index) => `<p${index === 0 ? ' id="suspend-summary"' : ' class="hint"'}>${esc(line)}</p>`).join('')}</div>
      <div class="sheet-actions"><button type="button" class="btn" data-close>Cerrar</button></div>
    </div>`);
}

function openPlayerMenu(m, p) {
  if (!p) return;
  const match = m || knownMatches().find((item) => item.id === p.matchId) || null;
  const own = canEditPlayer(p, actor());
  const phoneView = withAgendaPhone(p);
  const panel = playerPanelPieces(p, null, MENU_PANEL, personKey(p, app.players));
  const payList = recordedPaymentList(p, 'menu-payments');
  const pendingInList = paymentShares(p).some((share) => share.kind === 'pending' && share.amount > 0);
  const payStatus = payMarkup(p, { hidePending: pendingInList });
  const payLine = `${payStatus || (payList ? '' : '<p class="hint" id="menu-unpaid">Sin pago cargado</p>')}${payList}`;
  const paidAlready = p.paid === true || paymentParts(p).received > 0;
  const canAnnotate = !!(match && canAdd(match, actor().uid));
  const suspend = suspensionControls(p);
  openSheet(`
    ${suspend.html}
    <div class="name-share">
      <h3 class="${suspendedClass(p).trim()}">${suspendedName(p, shownName(p))}</h3>
      ${playerShareButton('pm-share')}
      ${playerMoreControl('pm-more', panel, shareRosterId(p))}
    </div>
    <div class="player-panel" id="menu-panel">${panel.nickHtml}${panel.balance}${panel.err}${panel.notesHtml}${panel.statsButton}</div>
    <p class="hint">${fullNameBehind(p, app.roster) ? `<span id="menu-full-name" class="${suspendedClass(p).trim()}">${suspendedName(p, p.name)}</span> · ` : ''}${phoneView.phone ? esc(displayFromWa(phoneView.phone)) + ' · ' : phoneHidden(phoneView) ? esc(PRIVATE_WA_TEXT) + ' · ' : ''}Agregó: ${p.addedBy ? orgNameHtml(p.addedBy, p.addedByUid) : '?'}</p>
    <div class="menu-pay" id="menu-pay">${payLine}</div>
    ${canAnnotate ? signupFields(p, match) : (signedUpWithLine(p) ? `<p class="hint" id="signed-up-line">${orgTextHtml(signedUpWithLine(p), [{ name: p.signedUpWithName, uid: p.signedUpWith }])}</p>` : '')}
    <div class="menu">
      ${canAnnotate ? `<button class="btn" id="pm-pay">${paidAlready ? 'Editar pago' : 'Cargar pago'}</button>` : ''}
      ${phoneView.phone && match ? `<a class="btn" id="pm-wa" href="${esc(waHref(phoneView.phone, waMessage(match, p)))}" target="_blank" rel="noopener"${confirmSenderAttr(p, waMessage(match, p))}>${ICON.wa}Mandar WhatsApp</a>` : phoneHidden(phoneView) ? `<button class="btn" type="button" disabled>${esc(PRIVATE_WA_TEXT)}</button>` : `<button class="btn" id="pm-phone"${own ? '' : ' disabled'}>Cargar WhatsApp</button>`}
      <button class="btn" id="pm-profile">Ver perfil</button>
      ${canAnnotate && canMarkHold(p) && !isForeignPendingSignup(p, actor().uid) ? '<button class="btn" id="pm-mark-hold">Marcar como a confirmar</button>' : ''}
      ${p.tentative === true && canConfirmSpot(p, actor().uid) ? '<button class="btn" id="pm-confirm-spot">Confirmar lugar</button>' : ''}
      ${canAnnotate && !isWaiting(p) && !isNoPlay(p) ? `<button class="btn" id="pm-attendance">${p.confirmed === 'si' ? 'Quitar confirmación' : 'Confirmó asistencia'}</button>` : ''}
      ${p.tentative === true && p.confirmed === 'no' ? '<p class="hint">No juega · se puede liberar el lugar</p>' : ''}
      <button class="btn" id="pm-edit"${own || canAnnotate || canWritePlayer(p, actorWithRole()) ? '' : ' disabled'}>${ICON.edit}Editar</button>
      ${own ? '' : `<p class="hint edit-lock" id="edit-lock">${esc(EDIT_LOCK_TEXT)}</p>`}
      ${isGuest(p) ? '' : '<button class="btn" id="pm-friend">Agregar invitado</button>'}
      ${!isWaiting(p) && !isNoPlay(p) && canAnnotate && !isForeignPendingSignup(p, actor().uid) ? '<button class="btn" id="pm-wait">Bajar a lista de espera</button>' : ''}
      ${!isWaiting(p) && !isNoPlay(p) && canAnnotate ? '<button class="btn" id="pm-no-play">No jugó pero pagó</button>' : ''}
      ${isNoPlay(p) && canAnnotate ? '<button class="btn" id="pm-back">Volver al partido</button>' : ''}
      ${canAnnotate && !isWaiting(p) && !isNoPlay(p) && canSanctionPlayer(app.roster, p, actor()) ? `<button class="btn" id="pm-falta">${ICON.cards}Sancionar</button>` : ''}
      ${isForeignPendingSignup(p, actor().uid)
        ? `<p class="hint" id="foreign-pending-hint">${esc(foreignPendingText(p))}</p>`
        : `<button class="btn danger" id="pm-del">${ICON.trash}${isWaiting(p) ? 'Quitar de la espera' : 'Quitar del partido'}</button>`}
      <button class="btn ghost" data-close>Cancelar</button>
    </div>`);
  bindPlayerPanel(sheet, p, null, MENU_PANEL, panel);
  // v353: el menú del jugador actualiza su deuda sin tocar el apodo ni los otros campos.
  const menuPanel = sheet.querySelector('#menu-panel');
  if (menuPanel) {
    let shownBalance = panel.balance;
    let menuDebtData = debtDataSnapshot();
    menuPanel.refreshDebtData = () => {
      if (!menuPanel.isConnected) return;
      const data = debtDataSnapshot();
      if (sameDebtData(menuDebtData, data)) return;
      menuDebtData = data;
      const fresh = app.players.find((item) => item.id === p.id) || p;
      const next = playerPanelPieces(fresh, null, MENU_PANEL, personKey(fresh, app.players));
      if (next.balance === shownBalance) return;
      const balance = menuPanel.querySelector('#menu-balance');
      if (!balance) return;
      shownBalance = next.balance;
      balance.outerHTML = next.balance;
      Object.assign(panel, next);
      bindPlayerBalance(menuPanel, fresh, null, MENU_PANEL, panel);
    };
  }
  bindAnnulList($('#menu-payments'), p);
  bindSuspensionControls(sheet, suspend.rosterId, suspend.card);
  const menuShare = $('#pm-share');
  if (menuShare) menuShare.onclick = () => copyPlayerLink(shareRosterId(p));
  bindPlayerMore('pm-more', { rosterId: shareRosterId(p), phone: phoneView.phone || '', player: p, panel });
  $('#pm-profile').onclick = () => { closeSheet(); openPlayerProfile(p, match?.id); };
  const markHold = $('#pm-mark-hold');
  if (markHold) markHold.onclick = () => markPlayerHold(app.players.find((item) => item.id === p.id) || p);
  const payBtn = $('#pm-pay');
  if (payBtn) payBtn.onclick = () => openPaymentForm(match, p);
  const signupBox = $('#signed-up-with');
  if (signupBox) signupBox.onchange = () => {
    const signup = readSignup(signupBox);
    if (!signup.signedUpWith) return;
    const moveBlock = signupMoveBlock(match, p, signup);
    if (moveBlock) {
      toast(moveBlock);
      signupBox.value = signupStaffOptions(p, match).selected;
      return;
    }
    run(app.store.updatePlayer(p.id, signup), 'Se anotó con actualizado');
  };
  const loadPhone = $('#pm-phone');
  if (loadPhone && own) loadPhone.onclick = () => { closeSheet(); app.wantPhoneForm = true; openPlayerProfile(p, match?.id); };
  const spot = $('#pm-confirm-spot');
  if (spot) spot.onclick = () => { closeSheet(); clearReservedSpot(p); };
  const attendance = $('#pm-attendance');
  if (attendance) attendance.onclick = () => {
    const yes = p.confirmed !== 'si';
    attendanceHolds.set(p.id, { confirmed: yes ? 'si' : null, at: yes ? Date.now() : null, until: Date.now() + 10000 });
    const current = app.players.find((item) => item.id === p.id);
    if (current) {
      current.confirmed = yes ? 'si' : null;
      current.confirmedAt = yes ? Date.now() : null;
    }
    closeSheet();
    render();
    run(app.store.setAttendance(p.id, yes ? 'si' : null), yes ? 'Quedó confirmado' : 'Se quitó la confirmación');
  };
  const faltaBtn = $('#pm-falta');
  if (faltaBtn && match) faltaBtn.onclick = () => openFaltaForm(match, p);
  if (match && !$('#pm-edit').disabled) $('#pm-edit').onclick = () => openPlayerForm(match, p);
  const addGuest = $('#pm-friend');
  if (addGuest && match) addGuest.onclick = () => openFriendForm(match, p);
  const demote = $('#pm-wait');
  if (demote && match) demote.onclick = () => demoteToWait(match, p);
  const noPlayBtn = $('#pm-no-play');
  if (noPlayBtn && match) noPlayBtn.onclick = () => markPaidNoPlay(match, p);
  const backBtn = $('#pm-back');
  if (backBtn && match) backBtn.onclick = () => restoreNoPlay(match, p);
  const del = $('#pm-del');
  if (match && del) del.onclick = () => (isNoPlay(p) ? removeNoPlayPlayer(match, p) : removeMatchPlayer(match, p));
}

const ask = $('#ask');
function askNotice(message) {
  return askConfirm(message, { notice: true });
}
function askConfirm(message, { danger = false, notice = false, okText = 'Aceptar', alert = false } = {}) {
  return new Promise((resolve) => {
    let settled = false;
    let pushed = false;
    const finish = (ok, fromPop = false) => {
      if (settled) return;
      settled = true;
      window.removeEventListener('popstate', onPop);
      ask.removeEventListener('cancel', onCancel);
      ask.removeEventListener('close', onClose);
      ask.onclick = null;
      if (ask.open) ask.close();
      if (pushed && !fromPop) {
        const done = () => {
          window.removeEventListener('popstate', done);
          resolve(!!ok);
        };
        window.addEventListener('popstate', done);
        history.back();
        return;
      }
      resolve(!!ok);
    };
    const onPop = () => finish(false, true);
    const onCancel = (event) => { event.preventDefault(); finish(false); };
    const onClose = () => finish(false);
    const cancel = notice ? '' : '<button type="button" class="btn" id="ask-cancel">Cancelar</button>';
    const lead = alert ? '<p class="ask-alert-lead" id="app-ask-lead"><strong></strong></p>' : '';
    ask.innerHTML = `<div class="ask-card" id="app-ask">${lead}<p id="app-ask-text"></p><div class="sheet-actions">${cancel}<button type="button" class="btn ${danger ? 'danger solid' : 'primary'}" id="ask-ok">${esc(okText)}</button></div></div>`;
    if (alert) {
      const parts = splitAlertMessage(message);
      const leadEl = ask.querySelector('#app-ask-lead strong');
      if (leadEl) leadEl.textContent = parts.lead;
      ask.querySelector('#app-ask-text').textContent = parts.body;
      playAlertCue();
    } else {
      ask.querySelector('#app-ask-text').textContent = String(message || '');
    }
    const cancelBtn = ask.querySelector('#ask-cancel');
    if (cancelBtn) cancelBtn.onclick = () => finish(false);
    ask.querySelector('#ask-ok').onclick = () => finish(!notice);
    ask.onclick = (event) => { if (event.target === ask) finish(false); };
    ask.addEventListener('cancel', onCancel);
    ask.addEventListener('close', onClose);
    if (!ask.open) ask.showModal();
    ask.querySelector('#ask-ok').focus();
    history.pushState({ ask: 1 }, '');
    pushed = true;
    window.addEventListener('popstate', onPop);
  });
}

function askYesNo(title) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (yes) => {
      if (settled) return;
      settled = true;
      resolve(!!yes);
      closeSheet();
    };
    openSheet(`
      <h3>${esc(title)}</h3>
      <div class="choice">
        <button type="button" class="btn primary" id="ask-yes">Sí</button>
        <button type="button" class="btn" id="ask-no">No</button>
      </div>`);
    $('#ask-yes').onclick = () => finish(true);
    $('#ask-no').onclick = () => finish(false);
    // Si venimos de otra pregunta, su 'close' llega tarde con la hoja ya abierta: no cuenta como No.
    const onClose = () => {
      if (sheet.open) return;
      sheet.removeEventListener('close', onClose);
      finish(false);
    };
    sheet.addEventListener('close', onClose);
  });
}

async function clearSettledPayment(playerId) {
  const player = app.players.find((item) => item.id === playerId);
  if (!player) return;
  const pending = paymentParts(player).pending;
  if (pending > 0) {
    await app.store.setPayment(playerId, {
      paid: true,
      split: true,
      freePlay: false,
      cash: 0,
      transfer: 0,
      pendingTransfer: pending,
      fromCredit: 0,
      pendingTo: player.pendingTo || null,
    }, app.who);
    return;
  }
  await app.store.setPayment(playerId, { paid: false, split: true }, app.who);
}

async function applyPromoSettlement(person, plan) {
  if (!plan) return false;
  const beneficiary = promoPayer(person);
  const key = personKey(beneficiary, app.players);
  const net = new Map();
  for (const credit of plan.credits || []) {
    const name = collectorIdentity(credit.name || actor().name).name || actor().name;
    net.set(name, roundMoney((net.get(name) || 0) + credit.amount));
  }
  for (const spend of plan.spends || []) {
    const name = collectorIdentity(spend.name || '').name;
    if (!name) continue;
    net.set(name, roundMoney((net.get(name) || 0) - spend.amount));
  }
  const moves = [];
  for (const [organizerName, delta] of net) {
    if (!delta) continue;
    const found = collectorIdentity(organizerName);
    if (!found.uid || !key) throw Object.assign(new Error('No se puede guardar el saldo sin identificar a quien pagó.'), { code: 'invalid-credit' });
    moves.push({
      personKey: key,
      organizerUid: found.uid,
      organizerName: found.name,
      name: beneficiary.name || '',
      delta,
    });
  }
  const done = [];
  try {
    const promoMatch = beneficiary?.matchId ? knownMatches().find((item) => item.id === beneficiary.matchId) || null : null;
    for (const move of moves) {
      const reason = move.delta > 0 ? 'Ajuste por promo (devolución a crédito)' : 'Pago de partido con crédito (promo)';
      await app.store.adjustCredit({ ...move, reason, match: promoMatch, rosterId: beneficiary?.rosterId || '' }, app.who);
      done.push(move);
    }
    for (const row of plan.payments || []) {
      const wasAuto = app.players.find((item) => item.id === row.playerId)?.autoCredit === true;
      await app.store.setPayment(row.playerId, {
        paid: true,
        split: true,
        freePlay: false,
        cash: row.cash,
        transfer: row.transfer,
        pendingTransfer: row.pending,
        fromCredit: row.fromCredit,
        cashTo: row.cash > 0 ? row.cashTo : null,
        transferTo: row.transfer > 0 ? row.transferTo : null,
        transferParts: row.transferParts,
        pendingTo: row.pending > 0 ? row.pendingTo : null,
        creditTo: row.fromCredit > 0 ? row.creditTo : null,
        autoCredit: row.fromCredit > 0 && (wasAuto || (plan.spends || []).length > 0),
      }, app.who);
    }
    for (const id of plan.clearIds || []) {
      if ((plan.payments || []).some((row) => row.playerId === id)) continue;
      await clearSettledPayment(id);
    }
    for (const move of moves) {
      if (!(move.delta > 0)) continue;
      await app.store.recordCreditLoad({
        match: null,
        player: { ...beneficiary, creditTo: move.organizerName },
        amount: move.delta,
        solo: true,
      });
    }
  } catch (error) {
    for (const move of done) await app.store.adjustCredit({ ...move, delta: roundMoney(-move.delta), reason: 'Reversa por error al guardar' }, app.who);
    throw error;
  }
  return true;
}

async function settlePromoForMatch(matchId, { leaving = false, joining = false } = {}) {
  const people = app.players.filter((item) => item.matchId === matchId && item.waiting !== true && !isFreePlay(item) && !isNoPlay(item));
  const seen = new Set();
  for (const person of people) {
    const key = personKey(person, app.players);
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    const prices = livePrices();
    const matches = knownMatches();
    const plan = leaving
      ? promoSettleLeaving({ player: person, players: app.players, matches, prices, matchId })
      : promoSettleJoining({
        player: person,
        players: app.players,
        matches,
        prices,
        matchId,
        balances: creditBalances(app.credits, personKey(promoPayer(person), app.players)),
      });
    if (plan) await applyPromoSettlement(person, plan);
    else if (leaving) await refundAutoCredit(person);
  }
  if (!leaving) return;
  for (const person of app.players.filter((item) => item.matchId === matchId && (item.waiting === true || isFreePlay(item) || isNoPlay(item)))) {
    await refundAutoCredit(person);
  }
}

/** Al quedar un solo partido de la promo, cobra el precio de Ajustes y el sobrante es saldo de quien pagó. */
async function unwindPromoPayment(player, rows = app.players) {
  if (!player || player.waiting === true || isFreePlay(player)) return false;
  const refund = promoRefundAfterFree({ player, players: rows, matches: knownMatches(), prices: livePrices() });
  if (!refund || (!(refund.payments || []).length && !(refund.credits || []).length)) return false;
  const beneficiary = promoPayer(player);
  const key = personKey(beneficiary, app.players);
  if (refund.credits.length && !key) throw Object.assign(new Error('No se puede guardar el saldo sin identificar a quien pagó.'), { code: 'invalid-credit' });
  const grants = [];
  for (const credit of refund.credits || []) {
    const found = collectorIdentity(credit.name || actor().name);
    if (!found.uid) throw Object.assign(new Error('No encuentro al organizador que cobró lo que sobra.'), { code: 'invalid-credit' });
    grants.push({
      personKey: key,
      organizerUid: found.uid,
      organizerName: found.name,
      name: beneficiary.name || '',
      delta: credit.amount,
    });
  }
  for (const row of refund.payments || []) {
    const wasAuto = app.players.find((item) => item.id === row.playerId)?.autoCredit === true;
    await app.store.setPayment(row.playerId, {
      paid: true,
      split: true,
      freePlay: false,
      cash: row.cash,
      transfer: row.transfer,
      pendingTransfer: row.pending,
      fromCredit: row.fromCredit,
      cashTo: row.cash > 0 ? row.cashTo : null,
      transferTo: row.transfer > 0 ? row.transferTo : null,
      transferParts: row.transferParts,
      pendingTo: row.pending > 0 ? row.pendingTo : null,
      creditTo: row.fromCredit > 0 ? row.creditTo : null,
      autoCredit: wasAuto && row.fromCredit > 0,
    }, app.who);
  }
  for (const id of refund.clearIds || []) {
    if (id === player.id || (refund.payments || []).some((row) => row.playerId === id)) continue;
    await clearSettledPayment(id);
  }
  const unwindMatch = player?.matchId ? knownMatches().find((item) => item.id === player.matchId) || null : null;
  for (const move of grants) await app.store.adjustCredit({ ...move, reason: 'Devolución por promo a crédito', match: unwindMatch, rosterId: beneficiary?.rosterId || '' }, app.who);
  for (const credit of grants) {
    await app.store.recordCreditLoad({
      match: null,
      player: { ...beneficiary, creditTo: credit.organizerName },
      amount: credit.delta,
      solo: true,
    });
  }
  return true;
}

async function markPaidNoPlay(m, p) {
  if (!m || !p || isNoPlay(p) || isWaiting(p) || !canAdd(m, actor().uid)) return;
  const top = firstEligibleWaiting({
    match: m,
    waiting: waitingOf(m.id),
    players: app.players,
    matches: knownMatches(),
    roster: app.roster,
    skipIds: [p.id],
  });
  const mainLeft = playersOf(m.id).filter((item) => item.id !== p.id).length;
  const needsPromote = !!top && mainLeft < capOf(m);
  const go = (promote) => {
    closeSheet();
    const job = (async () => {
      await app.store.setNoPlay(p.id, true);
      if (!promote) return;
      const res = await app.store.promoteFromWaiting(top.id);
      await applyAutoCredit(top.id);
      await offerPromotionWhatsApp(top, m);
      await offerPromotionsAfterAutoDrop(res, new Set([m.id]));
    })().then(() => true);
    run(job, promote ? `${top.name} pasó al partido` : `${shownName(p)} quedó en No jugó pero pagó`)
      .then((ok) => { if (ok) openNoPlayPayment(m, p.id); });
  };
  if (!needsPromote) {
    closeSheet();
    go(false);
    return;
  }
  askYesNo(`¿Subir a ${top.name}, el primero de la lista de espera?`).then(go);
}

/**
 * v239: al pasar a «No jugó pero pagó» se abre Cargar pago para anotar el
 * efectivo o la transferencia. Si ya figura pagado, no hace falta.
 */
function openNoPlayPayment(m, playerId) {
  const fresh = (app.players || []).find((item) => item.id === playerId);
  if (!fresh || fresh.paid === true || sheet.open) return;
  openPaymentForm(m, fresh);
}

/**
 * v245 (pedido 12): alguien que se bajó (o lo sacaron) acepta pagar igual.
 * Entra directo en «No jugó pero pagó»: no ocupa lugar, no va a la espera y
 * no mueve al reemplazo. Después se abre Cargar pago. El cálculo del día
 * cambia, y la compensación guardada ofrece Recalcular.
 */
function openNoPlayAdd(m) {
  if (!m || !canAdd(m, actor().uid)) return;
  openSheet(`
    <form id="no-play-form" novalidate>
      <h3>Agregar a No jugó pero pagó</h3>
      <p class="hint">Para alguien que ya no está en la lista y paga igual. No ocupa lugar ni cambia a quien lo reemplazó.</p>
      <label class="field"><span>Jugador</span><input id="no-play-name" maxlength="60" autocomplete="off" placeholder="Buscá en Jugadores" aria-label="Jugador"></label>
      <ul class="roster-hits" id="no-play-hits" hidden></ul>
      <p class="hint" id="no-play-error" hidden></p>
      <div class="sheet-actions">
        <button type="button" class="btn" data-close>Cancelar</button>
        <button type="submit" class="btn primary" id="no-play-save">Agregar</button>
      </div>
    </form>`);
  const field = $('#no-play-name');
  const hits = $('#no-play-hits');
  const error = $('#no-play-error');
  if (!field || !hits) return;
  bindGuestSuggest(field, hits, m);
  $('#no-play-form').onsubmit = async (e) => {
    e.preventDefault();
    const name = String(field.value || '').trim().replace(/\s+/g, ' ');
    const person = field.dataset.rosterId ? app.roster.find((item) => item.id === field.dataset.rosterId) : null;
    const show = (text) => { if (error) { error.hidden = false; error.textContent = text; } };
    if (!name) { show('Escribí o elegí un jugador.'); return; }
    const data = person
      ? { name: person.name, shortName: person.shortName || '', phone: person.phone || '', rosterId: person.id, phoneKey: person.phoneKey || '', hasPhone: person.hasPhone === true, phoneShared: person.phoneShared === true }
      : { name };
    const taken = signupError(m.id, [{ name: data.name, phone: data.phone || '', rosterId: data.rosterId || '', phoneKey: data.phoneKey || '', hasPhone: data.hasPhone === true }]);
    if (taken) { show(taken); return; }
    closeSheet();
    const pid = await run(app.store.addPlayer(m, data, app.who, { noPlay: true }), `${data.name} quedó en No jugó pero pagó`);
    if (typeof pid === 'string' && pid) openNoPlayPayment(m, pid);
  };
}

async function restoreNoPlay(m, p) {
  if (!m || !p || !isNoPlay(p) || !canAdd(m, actor().uid)) return;
  if (playersOf(m.id).length >= capOf(m)) {
    toast('No hay lugar en el partido.');
    return;
  }
  closeSheet();
  run((async () => {
    await app.store.setNoPlay(p.id, false);
    await applyAutoCredit(p.id);
  })(), `${shownName(p)} volvió al partido`);
}

/* ───────── v317: sanciones de jugadores de otro organizador ───────── */
/**
 * Cartel de sanción al bajar: si el organizador actual es titular de la ficha (o no hay ficha), como siempre.
 * Si NO es titular (tampoco el admin), no se pregunta: devuelve { ping: true } y, después de la baja,
 * se le deja un aviso al titular en Próximos.
 */
async function askBajaOrPing(match, player, opts = {}) {
  if (canSanctionPlayer(app.roster, player, actor())) return askBajaPoints(match, player, opts);
  return { ping: true };
}

async function sendSanctionPings(match, player) {
  try {
    const preview = bajaPreview({ name: shownName(player), date: match?.date, time: match?.time });
    const list = buildSanctionPings({
      roster: app.roster,
      player,
      match,
      actor: actor(),
      matchLabel: behaviorMatchLabel(match),
      preview,
    });
    if (!list.length || typeof app.store?.addSanctionPings !== 'function') return;
    await app.store.addSanctionPings(list);
  } catch (error) {
    // El aviso es secundario: si falla, la baja ya quedó hecha.
    console.error('aviso de sanción', error?.code || 'sin-codigo', error);
  }
}

function sanctionPingsHtml() {
  if (app.guestPlayer) return '';
  const rows = mySanctionPings(app.sanctionPings, actor().uid);
  if (!rows.length) return '';
  return `<div class="remind-banners sanction-pings" id="sanction-pings">${rows.map((ping) => `<div class="remind-banner sanction-ping" data-sanction-ping="${esc(ping.id)}">
      <strong>${esc(ping.byName || 'Otro organizador')} bajó a ${esc(ping.playerName || 'un jugador')} de tu lista</strong>
      <small>${esc(ping.matchLabel || 'Partido')} · Le correspondería: ${esc(pingSanctionText(ping, formatSignedPoints))}${ping.suggestSuspend === true ? ' · sugiere suspender' : ''}</small>
      <div class="sanction-ping-actions">
        <button type="button" class="btn" data-ping-apply="${esc(ping.id)}">Aplicar sanción</button>
        <button type="button" class="btn" data-ping-dismiss="${esc(ping.id)}">Descartar</button>
      </div>
    </div>`).join('')}</div>`;
}

async function applySanctionPing(ping) {
  const rosterId = String(ping?.rosterId || '');
  if (!rosterId || !(app.roster || []).some((row) => row.id === rosterId)) {
    toast('Esa ficha ya no está en Jugadores. Se cierra el aviso.');
    await app.store.deleteSanctionPing(ping.id);
    return;
  }
  const points = Number(ping.points) || 0;
  if (points !== 0) {
    await app.store.addBehavior(rosterId, {
      type: 'baja',
      points,
      reason: ping.reason || 'Baja del partido',
      comment: `Bajado por ${ping.byName || 'otro organizador'}`.slice(0, 300),
      matchId: ping.matchId || '',
      matchLabel: ping.matchLabel || '',
    });
  }
  if (ping.suggestSuspend === true) {
    await app.store.setSuspension(rosterId, { note: ping.reason || 'Baja del partido', date: todayISO() });
  }
  await app.store.deleteSanctionPing(ping.id);
  toast(points !== 0 || ping.suggestSuspend === true ? `Sanción aplicada a ${ping.playerName || 'el jugador'}` : 'No correspondía descontar puntos: aviso cerrado');
}

function bindSanctionPings() {
  const box = $('#sanction-pings');
  if (!box) return;
  box.onclick = (event) => {
    const apply = event.target.closest('[data-ping-apply]');
    const dismiss = event.target.closest('[data-ping-dismiss]');
    const id = apply?.dataset.pingApply || dismiss?.dataset.pingDismiss;
    if (!id) return;
    const ping = (app.sanctionPings || []).find((row) => row.id === id);
    if (!ping) return;
    const button = apply || dismiss;
    button.disabled = true;
    const done = apply ? applySanctionPing(ping) : app.store.deleteSanctionPing(ping.id);
    Promise.resolve(done).catch((error) => {
      console.error(error?.code || 'sin-codigo', error);
      toast(error?.code === 'permission-denied'
        ? (isAdminUser() ? 'No se pudo guardar: faltan permisos (reglas de Firestore).' : WRITE_GENERIC)
        : saveErrorText(error, error?.message || 'No se pudo guardar.'));
    }).finally(() => {
      if (button.isConnected) button.disabled = false;
      if (route().name === 'home') renderHome();
    });
  };
}

function behaviorMatchLabel(match) {
  if (!match?.date) return '';
  return `${capitalize(labelDate(match.date))} · ${match.time || '--:--'} hs`;
}

function askPanel(html, { danger = false, okText = 'Aceptar', read } = {}) {
  return new Promise((resolve) => {
    let settled = false;
    let pushed = false;
    const finish = (value, fromPop = false) => {
      if (settled) return;
      settled = true;
      window.removeEventListener('popstate', onPop);
      ask.removeEventListener('cancel', onCancel);
      ask.removeEventListener('close', onClose);
      ask.onclick = null;
      if (ask.open) ask.close();
      if (pushed && !fromPop) {
        const done = () => {
          window.removeEventListener('popstate', done);
          resolve(value);
        };
        window.addEventListener('popstate', done);
        history.back();
        return;
      }
      resolve(value);
    };
    const onPop = () => finish(null, true);
    const onCancel = (event) => { event.preventDefault(); finish(null); };
    const onClose = () => finish(null);
    ask.innerHTML = `<div class="ask-card" id="app-ask">${html}<div class="sheet-actions"><button type="button" class="btn" id="ask-cancel">Cancelar</button><button type="button" class="btn ${danger ? 'danger solid' : 'primary'}" id="ask-ok">${esc(okText)}</button></div></div>`;
    const cancelBtn = ask.querySelector('#ask-cancel');
    if (cancelBtn) cancelBtn.onclick = () => finish(null);
    let savingAsk = false;
    ask.querySelector('#ask-ok').onclick = () => {
      if (savingAsk) return;
      if (!read) { finish(true); return; }
      const value = read();
      if (value == null) return;
      savingAsk = true;
      const button = ask.querySelector('#ask-ok');
      if (button) button.disabled = true;
      finish(value);
    };
    ask.onclick = (event) => { if (event.target === ask) finish(null); };
    ask.addEventListener('cancel', onCancel);
    ask.addEventListener('close', onClose);
    if (!ask.open) ask.showModal();
    ask.querySelector('#ask-ok').focus();
    history.pushState({ ask: 1 }, '');
    pushed = true;
    window.addEventListener('popstate', onPop);
  });
}

function askBajaPoints(match, player, { note = '', hideSuspend = false } = {}) {
  const preview = bajaPreview({ name: shownName(player), date: match?.date, time: match?.time });
  const rows = BAJA_TIERS.map((row) => `<tr class="${row.id === preview.id ? 'on' : ''}"><td>${esc(row.label)}</td><td>${row.points === 0 ? '0' : esc(formatSignedPoints(row.points))}</td></tr>`).join('');
  const html = `
    <p id="app-ask-text">¿Esta baja resta puntos de Comportamiento?${note ? `\n${note}` : ''}</p>
    <p class="hint" id="baja-who">${esc(preview.headline)}</p>
    <p class="hint" id="baja-now">${esc(preview.nowLine)}</p>
    <div class="baja-box" id="baja-box">${esc(preview.box)}</div>
    <table class="baja-tiers" id="baja-tiers"><tbody>${rows}</tbody></table>
    <label class="field"><span>Descontar puntos</span><div class="stepper points-step deduct-step"><button type="button" class="btn" data-step="-0.5" aria-label="Restar 0,5">−</button><span class="deduct-value"><b class="deduct-applied down">−</b><input id="baja-points" inputmode="decimal" autocomplete="off" value="${esc(formatPointMagnitude(preview.points))}"></span><button type="button" class="btn" data-step="0.5" aria-label="Sumar 0,5">+</button></div><span class="hint">Valor calculado automáticamente; lo podés editar.</span></label>
    ${hideSuspend ? '' : `<label class="checkline"><input type="checkbox" id="baja-suspend"${preview.suggestSuspend ? ' checked' : ''}><span>Suspender</span></label>`}
    <label class="checkline"><input type="checkbox" id="baja-paid"><span>Pagó el partido igual (no resta)</span></label>
    <div class="err" id="baja-err"></div>`;
  const panel = askPanel(html, { danger: true, okText: 'Confirmar quita de puntos', read: () => {
    const err = ask.querySelector('#baja-err');
    const paid = ask.querySelector('#baja-paid')?.checked === true;
    let points = 0;
    if (!paid) {
      const parsed = parseBajaPoints(ask.querySelector('#baja-points')?.value);
      if (!parsed.ok) { if (err) err.textContent = parsed.error; return null; }
      points = parsed.points;
    }
    if (err) err.textContent = '';
    return {
      points,
      paid,
      suspend: ask.querySelector('#baja-suspend')?.checked === true,
      reason: preview.reason,
      matchLabel: behaviorMatchLabel(match),
    };
  } });
  queueMicrotask(() => {
    const paid = ask.querySelector('#baja-paid');
    const input = ask.querySelector('#baja-points');
    if (!paid || !input) return;
    const box = input.closest('.stepper');
    const syncButtons = () => box?.querySelectorAll('[data-step]').forEach((btn) => { btn.disabled = input.disabled; });
    bindPointStepper(ask, input);
    paid.onchange = () => {
      input.disabled = paid.checked;
      input.value = paid.checked ? '0' : formatPointMagnitude(preview.points);
      paintPointField(input, false);
      syncButtons();
    };
  });
  return panel;
}

async function commitBajaPenalty(match, player, choice) {
  if (!removalDeducts(player)) return true;
  if (!choice) return false;
  const rosterId = suspensionRosterId(player);
  if ((choice.points !== 0 || choice.suspend) && !rosterId) {
    toast('No se anotaron puntos: no tiene ficha en Jugadores.');
    return true;
  }
  try {
    if (choice.points !== 0 && rosterId) {
      await app.store.addBehavior(rosterId, {
        type: 'baja',
        points: choice.points,
        reason: choice.reason,
        matchId: match?.id || '',
        matchLabel: choice.matchLabel || '',
      });
    }
    if (choice.suspend && rosterId) {
      await app.store.setSuspension(rosterId, { note: choice.reason, date: todayISO() });
    }
    return true;
  } catch (error) {
    toast(error?.code === 'permission-denied'
      ? (isAdminUser() ? 'Hay que publicar las reglas de Firestore para la colección behavior.' : WRITE_GENERIC)
      : saveErrorText(error, error?.message || 'No se pudo guardar el puntaje.'));
    return false;
  }
}

function openFaltaForm(match, player) {
  const rosterId = suspensionRosterId(player);
  const reasons = ['Llegó tarde', 'Faltó sin aviso', 'Mal comportamiento', 'Otro'];
  openSheet(`
    <form id="falta-form" novalidate>
      <h3>Sancionar</h3>
      <label class="field"><span>Motivo</span><select id="falta-reason">${reasons.map((reason) => `<option>${esc(reason)}</option>`).join('')}</select></label>
      <label class="field" id="falta-minutes-field" hidden><span>Minutos</span><input id="falta-minutes" inputmode="numeric" autocomplete="off" placeholder="Ej: 20"></label>
      <label class="field"><span>Descontar puntos</span><div class="stepper points-step deduct-step"><button type="button" class="btn" data-step="-0.5" aria-label="Restar 0,5">−</button><span class="deduct-value"><b class="deduct-applied down">−</b><input id="falta-points" inputmode="decimal" autocomplete="off" value="0,5"></span><button type="button" class="btn" data-step="0.5" aria-label="Sumar 0,5">+</button></div></label>
      <label class="field"><span>Comentario (opcional)</span><input id="falta-comment" maxlength="300" autocomplete="off"></label>
      <div class="field"><div class="err" id="falta-err"></div></div>
      <div class="sheet-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary" type="submit">Guardar</button></div>
    </form>`);
  const form = $('#falta-form');
  if (!form) return;
  const reason = $('#falta-reason');
  const minutesField = $('#falta-minutes-field');
  const sync = () => { if (minutesField) minutesField.hidden = reason?.value !== 'Llegó tarde'; };
  if (reason) reason.onchange = sync;
  sync();
  bindPointStepper(form, $('#falta-points'));
  let savingBehavior = false;
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (savingBehavior) return;
    savingBehavior = true;
    const submit = form.querySelector('button[type=submit]');
    if (submit) submit.disabled = true;
    const err = $('#falta-err');
    try {
    if (!rosterId) { if (err) err.textContent = 'No tiene ficha en Jugadores.'; return; }
    let text = reason?.value || '';
    if (text === 'Llegó tarde') {
      const mins = String($('#falta-minutes')?.value || '').trim();
      if (!/^\d+$/.test(mins) || Number(mins) <= 0) { if (err) err.textContent = 'Poné los minutos.'; return; }
      text = `Llegó tarde · ${mins} min`;
    }
    const parsed = parseBajaPoints($('#falta-points')?.value);
    if (!parsed.ok) { if (err) err.textContent = parsed.error; return; }
    if (parsed.points === 0) { if (err) err.textContent = 'Los puntos no pueden ser 0.'; return; }
      await app.store.addBehavior(rosterId, {
        type: 'falta',
        points: parsed.points,
        reason: text,
        comment: $('#falta-comment')?.value || '',
        matchId: match?.id || '',
        matchLabel: behaviorMatchLabel(match),
      });
      closeSheet();
      toast('Sanción registrada');
    } catch (error) {
      if (!err) return;
      err.textContent = error?.code === 'permission-denied'
        ? (isAdminUser() ? 'Hay que publicar las reglas de Firestore para la colección behavior.' : WRITE_GENERIC)
        : saveErrorText(error, error?.message || 'No se pudo guardar.');
    } finally {
      savingBehavior = false;
      if (submit && form.isConnected) submit.disabled = false;
    }
  };
}

async function removeNoPlayPlayer(m, p) {
  if (!m || !p || !isNoPlay(p)) return;
  const choice = await askBajaOrPing(m, p, { note: 'El pago no vuelve al saldo.' });
  if (!choice || (!choice.ping && !(await commitBajaPenalty(m, p, choice)))) return;
  closeSheet();
  run((async () => {
    await app.store.deletePlayer(p.id);
    if (choice.ping) await sendSanctionPings(m, p);
  })(), `${p.name} quitado`);
}

async function removeMatchPlayer(m, p, { forSuspend = false } = {}) {
  const fromMain = removalDeducts(p);
  const friends = guestsOf(m.id, p.id);
  let pingHolder = false;
  if (fromMain) {
    const choice = await askBajaOrPing(m, p, { hideSuspend: forSuspend });
    if (!choice) return false;
    pingHolder = choice.ping === true;
    if (!pingHolder && !(await commitBajaPenalty(m, p, choice))) return false;
  }
  const dropFriends = friends.length > 0 && await askYesNo(`¿Quitar también a sus invitados (${joinNames(friends.map((item) => item.name))})?`);
  const dropping = new Set([p.id, ...(dropFriends ? friends.map((item) => item.id) : [])]);
  const top = firstEligibleWaiting({
    match: m,
    waiting: waitingOf(m.id).filter((item) => !dropping.has(item.id)),
    players: app.players,
    matches: knownMatches(),
    roster: app.roster,
    skipIds: [...dropping],
  });
  const mainLeft = playersOf(m.id).filter((item) => !dropping.has(item.id)).length;
  const needsPromote = fromMain && !!top && mainLeft < capOf(m);
  const execute = async (promote) => {
    const exited = [];
    for (const id of dropping) {
      const person = app.players.find((item) => item.id === id);
      if (person && person.waiting !== true) exited.push(person);
      if (person) {
        await refundAutoCredit(person);
        await unwindPromoPayment(app.players.find((item) => item.id === id) || person);
        if (forSuspend) {
          const fresh = app.players.find((item) => item.id === id) || person;
          await suspendRemovePlayerAtomic(m, fresh);
        }
      }
    }
    if (!forSuspend) {
      for (const id of dropping) await app.store.deletePlayer(id);
    }
    for (const person of exited) await retargetPromoAfterExit(person);
    // v317: la baja quedó hecha: aviso al titular de la ficha si no soy titular.
    if (pingHolder) await sendSanctionPings(m, p);
    if (!promote) return;
    const res = await app.store.promoteFromWaiting(top.id);
    await applyAutoCredit(top.id);
    await offerPromotionWhatsApp(top, m);
    await offerPromotionsAfterAutoDrop(res, new Set([m.id]));
  };
  if (forSuspend) {
    const promote = needsPromote ? await askYesNo(`¿Subir a ${top.name}, el primero de la lista de espera?`) : false;
    await execute(promote);
    return true;
  }
  const go = (promote) => {
    run(execute(promote), promote ? `${top.name} pasó al partido` : `${p.name} quitado`);
  };
  if (!needsPromote) {
    closeSheet();
    go(false);
    return true;
  }
  askYesNo(`¿Subir a ${top.name}, el primero de la lista de espera?`).then(go);
  return true;
}

async function demoteToWait(m, p) {
  if (!p || isWaiting(p) || !canAdd(m, actor().uid)) return;
  const choice = await askBajaOrPing(m, p);
  if (!choice || (!choice.ping && !(await commitBajaPenalty(m, p, choice)))) return;
  const guests = guestsOf(m.id, p.id).filter((item) => !isWaiting(item));
  const also = guests.length > 0 && await askYesNo(`¿Bajar también a sus invitados (${joinNames(guests.map((item) => item.name))})?`);
  const moving = [p, ...(also ? guests : [])];
  closeSheet();
  let order = nextWaitOrder(waitingOf(m.id));
  const msg = also && guests.length ? `${p.name} y sus invitados pasaron a la lista de espera` : `${p.name} pasó a la lista de espera`;
  run((async () => {
    for (const item of moving) {
      const unwound = await unwindPromoPayment(item);
      if (unwound) {
        const pending = paymentParts(item).pending;
        if (pending > 0) {
          await app.store.setPayment(item.id, {
            paid: true, split: true, freePlay: false,
            cash: 0, transfer: 0, pendingTransfer: pending, fromCredit: 0,
            pendingTo: item.pendingTo || null,
          }, app.who);
        } else {
          await app.store.setPayment(item.id, { paid: false, split: true }, app.who);
        }
      }
      await app.store.moveToWaiting(item.id, order);
      order += 1;
      await retargetPromoAfterExit(item);
    }
    if (choice.ping) await sendSanctionPings(m, p);
  })(), msg);
}

function openFriendForm(m, host) {
  if (!host) return;
  const guestBlock = inviteBlock(matesOf(m.id), host.id);
  if (guestBlock) { toast(guestBlock); return; }
  const blocked = addBlock(m);
  if (blocked) { toast(blocked); return; }
  const hostLabel = shownName(host);
  const next = resolveFriendNames([''], friendNamesOf(m.id, host.id), hostLabel)[0]?.name || 'Invitado 1';
  const sameDay = sameDayHostMatches(m, host);
  openSheet(`
    <form id="friend-form" novalidate>
      <h3>Invitados de ${playerNameHtml(host, host.name)}</h3>
      <p class="hint">Si dejás el nombre vacío, sigue ${esc(next)}. Si ya está en Jugadores, elegilo de la lista. Cuentan para el cupo como cualquier jugador.</p>
      ${signupFields(null, m)}
      <div class="friend-box">
        ${guestQtyHtml(1)}
        <div id="friend-rows"></div>
        <p class="hint" id="friend-hint"></p>
      </div>
      ${sameDay.length ? `<fieldset class="access-box also-box" id="friend-also">
        <legend>También en sus partidos del día</legend>
        ${sameDay.map((row) => `<label class="checkline"><input type="checkbox" name="also" value="${esc(row.match.id)}"${row.blocked ? ' disabled' : ' checked'}><span>${esc(sameDayLine(row, m))}${row.blocked ? ` · ${esc(row.blocked)}` : ''}</span></label>`).join('')}
        <p class="hint">Los mismos invitados quedan anotados ahí también, así les toca la promo del día.</p>
      </fieldset>` : ''}
      <div class="field"><div class="err" id="friend-err"></div></div>
      <div class="sheet-actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary" type="submit">Agregar</button></div>
    </form>`);
  const form = $('#friend-form');
  bindGuestQty({ min: 1, value: 1, taken: friendNamesOf(m.id, host.id), match: m, hostLabel: () => hostLabel });
  form.onsubmit = async (e) => {
    e.preventDefault();
    const rows = friendRowValues();
    if (!rows.length) { $('#friend-err').textContent = 'Agregá al menos un invitado.'; return; }
    const picked = new Set([...form.querySelectorAll('input[name=also]:checked')].map((input) => input.value));
    const also = sameDay.filter((row) => !row.blocked && picked.has(row.match.id));
    // Los nombres salen de este partido; en los otros van los mismos (mismo anfitrión + nombre = misma persona).
    const resolved = guestsFromRows(rows, friendNamesOf(m.id, host.id), hostLabel);
    const result = await addSignedPlayer(m, host, host.waiting === true, false, rows, { resolved, also, reveal: true, hostLabel });
    if (isDuplicateText(result) || result === SUSPENDED_TEXT) $('#friend-err').textContent = result;
  };
}

/* ───────── código de acceso (opcional) ───────── */
function promptLogin(session) {
  return new Promise((resolve) => {
    const done = () => { releaseLogin = null; redrawLogin = null; resolve(); };
    releaseLogin = done;
    if (session.user) return done();
    const draw = (message = session.error || '') => {
      if (!replaceView(`
        <form class="gate" id="login-form">
          <img class="logo-mark" src="icons/icon-192.png?v=${esc(APP_VERSION)}" alt="" width="96" height="96">
          <h2>Entrar</h2>
          <p class="muted">Solo entran el administrador y los organizadores que él crea.</p>
          <label class="field"><span>Mail</span><input id="login-email" name="email" type="email" autocomplete="username" required></label>
          <label class="field"><span>Contraseña</span><input id="login-password" name="password" type="password" autocomplete="current-password" required></label>
          <div class="err" id="login-err">${esc(message)}</div>
          <button class="btn primary block" type="submit">Entrar</button>
          <button class="btn block" type="button" id="login-forgot">Olvidé mi contraseña</button>
          ${session.mode === 'firebase' ? '' : '<p class="footer-note">Demo: gustavo@demo.local · martin@demo.local</p>'}
        </form>`)) return;
      $('#login-form').onsubmit = async (e) => {
        e.preventDefault();
        try {
          await session.login($('#login-email').value, $('#login-password').value);
          if (session.user) done();
          else draw(session.error || 'No tenés acceso.');
        } catch (error) { draw(error.message || 'No se pudo entrar.'); }
      };
      $('#login-forgot').onclick = async () => {
        const email = $('#login-email').value.trim();
        if (!email) { $('#login-err').textContent = 'Poné el mail.'; return; }
        try {
          await session.forgot(email);
          draw('Te mandamos un mail para elegir una contraseña nueva.');
        } catch (error) { draw(error.message || 'No se pudo enviar el mail.'); }
      };
    };
    redrawLogin = () => { if (!session.user) draw(session.error || ''); };
    draw();
  });
}

function gate() {
  return new Promise((resolve) => {
    if (!ACCESS_CODE || localStorage.getItem(CODE_KEY) === ACCESS_CODE) return resolve();
    if (!replaceView(`
      <form class="gate" id="gate">
        <img class="logo-mark" src="icons/icon-192.png?v=${esc(APP_VERSION)}" alt="" width="96" height="96"><h2>Código de acceso</h2>
        <p class="muted">Pedile el código a Gustavo o Martín.</p>
        <label class="field"><input name="code" type="password" autocomplete="off" placeholder="Código" autofocus></label>
        <div class="err small" id="gate-err" style="color:var(--danger)"></div>
        <button class="btn primary block">Entrar</button>
      </form>`)) return;
    $('#gate').onsubmit = (e) => {
      e.preventDefault();
      if (e.target.code.value.trim() === ACCESS_CODE) { localStorage.setItem(CODE_KEY, ACCESS_CODE); resolve(); }
      else $('#gate-err').textContent = 'Código incorrecto';
    };
  });
}

/* ───────── arranque ───────── */
function syncTextSize() {
  const i = applyTextSize(readTextSize());
  const minus = $('#btn-text-smaller');
  const plus = $('#btn-text-bigger');
  if (minus) minus.disabled = i === 0;
  if (plus) plus.disabled = i === TEXT_SIZES.length - 1;
  const pick = $('#set-text-size');
  if (pick && pick.value !== String(i)) pick.value = String(i);
  requestAnimationFrame(placeBars);
}

function showGuestLoading() {
  document.documentElement.classList.add('anon-lock');
  if ($('#player-loading')) return;
  replaceView('<div id="player-loading">Cargando…</div>');
}
/** v247: no se pudo saber si el organizador del link lo suspendió: ni lista ni «NO TENÉS ACCESO». */
function showGuestAccessError() {
  document.documentElement.classList.add('anon-lock');
  replaceView(`<div class="anon-lock" id="player-check-error"><p><b>No pudimos cargar tus partidos.</b></p><p class="hint">Revisá la conexión y probá de nuevo.</p><p><button type="button" class="btn primary" id="player-check-retry">Reintentar</button></p></div>`);
  const btn = $('#player-check-retry');
  if (btn) btn.onclick = () => { location.reload(); };
}
/** v261: no se pudo saber el organizador del link de Autoservicio. */
function showGuestShareError() {
  document.documentElement.classList.add('anon-lock');
  replaceView(`<div class="anon-lock" id="player-share-error"><p><b>${esc(SHARE_TOKEN_LOAD_ERROR)}</b></p><p><button type="button" class="btn primary" id="player-share-retry">Reintentar</button></p></div>`);
  const btn = $('#player-share-retry');
  if (btn) btn.onclick = () => { location.reload(); };
}
function showAnonymousDenial() {
  document.documentElement.classList.add('anon-lock');
  try { if (sheet?.open) sheet.close(); } catch { /* sigue cerrado */ }
  const ask = document.getElementById('ask');
  try { if (ask?.open) ask.close(); } catch { /* sigue cerrado */ }
  replaceView(`<div class="anon-lock" id="player-locked"><p class="anon-warn" aria-hidden="true">⚠️</p><p><b>NO TENÉS ACCESO</b></p></div>`);
}

async function boot() {
  watchRevealViewport();
  applyTheme();
  watchTheme();
  clearWaChoice();
  clearMineFilter();
  const hello = $('#hello-name');
  if (hello) hello.textContent = '';
  $('#btn-back').onclick = () => {
    const r = route();
    if (r.name === 'teams') { location.hash = `#/partido/${encodeURIComponent(r.id)}`; return; }
    if (r.name === 'match') {
      const m = matchById(r.id);
      location.hash = m?.date && m.date < todayISO() ? '#/historial' : '#/';
      return;
    }
    if (r.name === 'profile') {
      if (app.profileMatchId) { location.hash = `#/partido/${encodeURIComponent(app.profileMatchId)}`; return; }
      location.hash = '#/jugadores';
      return;
    }
    if (r.name === 'stats') {
      location.hash = r.id ? `#/estadisticas/${r.mode}` : '#/';
      return;
    }
    if (r.name === 'users') { location.hash = hashForTab(savedTab()); return; }
    location.hash = '#/';
  };
  window.addEventListener('resize', placeBars);
  document.addEventListener('click', (e) => {
    const owePlayer = e.target.closest('[data-owe-player]');
    if (owePlayer) {
      e.preventDefault();
      e.stopPropagation();
      const player = app.players.find((item) => item.id === owePlayer.dataset.owePlayer);
      if (!player) return;
      const match = knownMatches().find((item) => item.id === player.matchId) || null;
      if (match && canAdd(match, actor().uid)) {
        openOwePayment(match, player);
        return;
      }
      openPlayerMenu(match, player);
      return;
    }
    const btn = e.target.closest('[data-owe-toggle]');
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    const id = btn.dataset.oweToggle;
    if (!app.oweOpen) app.oweOpen = new Set();
    if (app.oweOpen.has(id)) app.oweOpen.delete(id);
    else app.oweOpen.add(id);
    render();
  });
  $('#btn-text-smaller').onclick = () => { stepTextSize(-1); syncTextSize(); };
  $('#btn-text-bigger').onclick = () => { stepTextSize(1); syncTextSize(); };
  syncTextSize();
  $('#btn-settings').onclick = () => { if (app.session?.user) openSettings(); };
  $('#brand').onclick = (e) => {
    if (!app.session?.user) return;
    if (e.target.closest?.('img')) { brandIconTap(); return; }
    location.hash = '#/';
  };

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
      const refresh = () => { reg.update().catch(() => {}); };
      refresh();
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') refresh();
      });
    }).catch((e) => console.warn('SW', e));
  }

  if (isPlayerDeepLink(location.hash)) {
    app.session = openSession();
    await app.session.init();
    if (app.session.user) {
      document.documentElement.classList.remove('anon-lock');
      unlockShell();
    }
  }

  await gate();
  if (!app.session) {
    app.session = openSession();
    await app.session.init();
  }
  app.users = app.session.users || [];
  app.usersShown = app.session.usersReady !== false;
  app.session.subscribe(() => {
    const users = app.session.users || [];
    const user = app.session.user;
    const stamp = JSON.stringify([user?.uid || '', user?.name || '', user?.role || '', users.map((item) => [item.uid, item.name, item.role, item.active])]);
    const sameSession = stamp === app.sessionStamp;
    app.sessionStamp = stamp;
    app.users = users;
    if (user) {
      app.who = user.name;
      app.role = user.role;
      app.uid = user.uid;
    }
    if (app.store) {
      app.store.setActor(user);
      app.store.setLogStaff(users);
      ensureOrgColorsSaved();
    }
    if (sheet.open && app.refreshPaySheet) app.refreshPaySheet();
    if (sheet.open && app.refreshExpenseSheet) app.refreshExpenseSheet();
    // v253: en Usuarios no se redibuja con cada cambio, salvo cuando la lista llega por primera vez (sale de «Cargando…»).
    const usersArrived = app.usersShown === false && app.session.usersReady !== false;
    app.usersShown = app.session.usersReady !== false;
    if (!sameSession && app.loaded && (!sheet.open || !sheet.querySelector('input, textarea')) && (location.hash !== '#/usuarios' || usersArrived)) render();
  });
  while (!app.session.user && !isPlayerDeepLink(location.hash)) {
    lockShell();
    await promptLogin(app.session);
  }
  const guestLink = !app.session.user && isPlayerDeepLink(location.hash);
  if (!guestLink) {
    unlockShell();
    app.who = app.session.user.name;
    app.role = app.session.user.role;
    app.uid = app.session.user.uid;
    app.users = app.session.users || [];
    app.store = await createStore((e) => {
      // v240 (pedidos 5 y 15): el detalle, solo para el admin.
      showConnectionNotice(e);
    });
    $('#demo-banner').hidden = app.store.mode === 'firebase';
    app.store.setActor(app.session.user);
    app.store.setLogStaff(app.users);
    // v296: colores de los organizadores («cobró X»).
    Promise.resolve(app.store.loadOrgColors?.()).then((saved) => {
      app.orgColorsSaved = saved || { byUid: {} };
      ensureOrgColorsSaved();
      if (app.loaded) render();
    }).catch(() => {});
    if (app.store.mode === 'firebase') {
      const offline = () => { if (app.session?.user) showConnectionNotice({ code: 'offline' }); };
      window.addEventListener('offline', offline);
      if (navigator.onLine === false) offline();
    }
  } else {
    lockShell();
    document.documentElement.classList.add('anon-lock');
    app.guestPlayer = true;
    app.store = await createStore(() => {}, { guestRosterId: route().id, shareToken: route().share || '', linkKey: route().key || '' });
    $('#demo-banner').hidden = app.store.mode === 'firebase';
    app.store.setActor(null);
  }
  onStoreView = (view) => {
    const { matches, players, roster, rosterError, organizers, organizersError, venues, venuesError, prices, pricesError, credits, creditsError, history, historyMeta, historyError } = view;
    app.matches = applyScoreHold(matches || []); app.players = applyAttendanceHold(applyGoalHold(players || []));
    app.pendingWrites = view.pending === true;
    app.fromCache = view.fromCache === true;
    app.history = history || [];
    app.historyMeta = historyMeta || null;
    app.historyError = historyError || '';
    app.historyHasMore = view.historyHasMore === true;
    app.statsMatches = Array.isArray(view.statsMatches) ? view.statsMatches : [];
    app.statsPlayers = Array.isArray(view.statsPlayers) ? view.statsPlayers : [];
    app.statsLoading = view.statsLoading === true;
    app.statsError = view.statsError || '';
    { const blocked = app.store?.guestBlockedUids?.(); app.guestBlocked = Array.isArray(blocked) ? blocked : []; }
    app.historyLoading = view.historyLoading === true;
    app.rosterWatch = view.rosterWatch || [];
    app.rosterCovered = view.rosterCovered || [];
    app.rosterDates = view.rosterDates || [];
    app.rosterError = view.rosterError || '';
    // v252: con sesión, Jugadores todavía no llegó (el demo no manda el campo: está listo).
    app.rosterReady = view.rosterReady !== false;
    // v253: lo mismo para Próximos, Pasados y Registro (el demo no manda los campos: listos).
    app.matchesReady = view.matchesReady !== false;
    app.historyReady = view.historyReady !== false;
    app.logReady = view.logReady !== false;
    app.roster = roster || [];
    const pendingRoster = withPendingRoster(app.roster, app.rosterPending, Date.now());
    app.roster = pendingRoster.roster;
    app.rosterPending = pendingRoster.pending;
    // v249: en los partidos, el nombre y apodo de mi agenda (cada organizador el suyo).
    if (!app.guestPlayer) {
      app.players = playersSeenBy(app.players, app.roster);
      app.statsPlayers = playersSeenBy(app.statsPlayers, app.roster);
    }
    app.rosterNotes = view.rosterNotes || {};
    app.rosterFriends = view.rosterFriends || {};
    app.rosterPlayerNotes = view.rosterPlayerNotes || {};
    app.suspensions = view.suspensions || [];
    app.suspensionHistory = view.suspensionHistory || [];
    app.payBatches = view.payBatches || [];
    app.behavior = view.behavior || [];
    app.sanctionPings = view.sanctionPings || [];
    app.dropNotices = view.dropNotices || [];
    app.rosterLocks = view.rosterLocks || {};
    app.rosterRedirects = view.rosterRedirects || {};
    app.organizers = organizers || [];
    app.venues = venues || [];
    app.prices = prices || null;
    app.credits = credits || [];
    app.creditsError = creditsError || null;
    app.creditsReady = view.creditsReady === true;
    app.expenses = Array.isArray(view.expenses) ? view.expenses : [];
    app.expensesError = view.expensesError || null;
    app.playersReady = view.playersReady === true;
    if (app.guestPlayer) app.shareOrganizer = view.shareOrganizer || null;
    app.guestShareError = view.guestShareError || '';
    app.guestMatchError = view.guestMatchError || '';
    // v247: la página del jugador espera a saber si lo suspendieron antes de mostrar partidos.
    app.guestReady = view.guestReady !== false;
    app.guestAccessError = view.guestAccessError === true;
    app.guestHiddenError = view.guestHiddenError === true;
    if (Array.isArray(view.confirmSeen)) app.confirmSeen = view.confirmSeen;
    app.compensations = mergeHeldCompensations(view.compensations || []);
    app.usage = view.usage || null;
    if (app.role === 'admin' && $('#usage-meter')) {
      const next = usageMeterHtml(app.usage);
      $('#usage-meter').outerHTML = next;
    }
    app.log = view.log || [];
    app.logError = view.logError || '';
    if (!app.guestPlayer) clearConnectionNotice(view);
    if (!app.guestPlayer && rosterError && rosterError !== app.rosterError) showError(adminOnlyDetail(rosterError, isAdminUser()));
    app.rosterError = rosterError || null;
    if (!app.guestPlayer && organizersError && organizersError !== app.organizersError) showError(adminOnlyDetail(organizersError, isAdminUser()));
    app.organizersError = organizersError || null;
    if (!app.guestPlayer && venuesError && venuesError !== app.venuesError) showError(adminOnlyDetail(venuesError, isAdminUser()));
    app.venuesError = venuesError || null;
    if (!app.guestPlayer && pricesError && pricesError !== app.pricesError) showError(adminOnlyDetail(pricesError, isAdminUser()));
    app.pricesError = pricesError || null;
    app.loaded = true;
    // v310: detección liviana de cambios por referencia (O(1) por colección) sin JSON.stringify masivo.
    const nextSlots = Object.freeze([app.matches, app.players, app.history, app.historyMeta, app.historyError, app.historyHasMore, app.historyLoading, app.rosterWatch, app.rosterCovered, app.rosterDates, app.roster, app.rosterPending, app.suspensions, app.suspensionHistory, app.payBatches, app.dropNotices, app.behavior, app.sanctionPings, app.organizers, app.venues, app.prices, app.credits, app.expenses, app.expensesError, view.compensations, app.heldCompensations, app.log, app.logError, app.rosterError, app.organizersError, app.venuesError, app.pricesError, app.creditsError, app.confirmSeen, app.guestMatchError, app.statsMatches, app.statsPlayers, app.statsLoading, app.statsError, app.guestBlocked, app.guestReady, app.guestAccessError, app.guestHiddenError, app.guestShareError, app.shareOrganizer, app.rosterReady, app.matchesReady, app.historyReady, app.logReady]);
    const changed = hasViewChanged(app.viewSlots, nextSlots);
    app.viewSlots = nextSlots;
    scheduleRetroactiveAutoCredit();
    sgSyncGroups();
    scheduleCountHeal();
    if (!changed) return;
    if (sheet.open && app.refreshPaySheet) app.refreshPaySheet();
    if (sheet.open && app.refreshSwapSheet) app.refreshSwapSheet();
    if (sheet.open) {
      for (const node of sheet.querySelectorAll('#menu-panel, #credit-form')) {
        if (typeof node.refreshDebtData === 'function') node.refreshDebtData();
      }
    }
    // no redibujar debajo de un formulario abierto para no perder lo que se escribe
    if (!sheet.open || !sheet.querySelector('input, textarea, select')) render(); else pendingRender = true;
    fixOverflow();
    armReminderTimer();
  };
  app.store.subscribe(onStoreView);
  render();
  armReminderTimer();
  // Al cambiar el día, Hoy/Mañana y el historial se actualizan. El mismo día no redibuja.
  setInterval(() => { app.store?.syncDay?.(); }, 60_000);
}

// El aviso del navegador solo sale si la página está abierta cuando se cumplen
// las 2 horas y el permiso ya estaba concedido. No hay envío en segundo plano.
let reminderSeenAt = Date.now();
let reminderTimer = 0;
let reminderTimerAt = Infinity;
// v259: el «Sí, juego» del link es solo informativo. Un lugar pendiente (reservado
// por el organizador o anotado por Autoservicio) sigue pendiente hasta que un
// organizador toca «Confirmar lugar»; ya no se suelta solo al llegar el sí.

function armReminderTimer() {
  const now = Date.now();
  let next = now + 60_000;
  for (const m of app.matches) {
    const due = reminderDueAt(m);
    if (due != null && due > now) next = Math.min(next, due + 250);
  }
  if (reminderTimer && next >= reminderTimerAt - 50) return;
  clearTimeout(reminderTimer);
  reminderTimerAt = next;
  reminderTimer = setTimeout(checkReminderWindow, Math.max(250, next - now));
}

function checkReminderWindow() {
  reminderTimer = 0;
  reminderTimerAt = Infinity;
  const now = Date.now();
  const prev = reminderSeenAt;
  reminderSeenAt = now;
  const crossed = matchesCrossingReminderWindow(app.matches, prev, now);
  for (const m of crossed) {
    if (needsReminderBanner(m, myReminderPlayers(m.id), now)) fireReminderNotification(m);
  }
  if (crossed.length && (!sheet.open || !sheet.querySelector('input, textarea'))) render();
  armReminderTimer();
}

const notifyOnKey = (uid) => `f7c-notify-on:${uid}`;
const notifySeenKey = (uid) => `f7c-notify-seen:${uid}`;
let activityOpenedAt = 0;
const activityPinged = new Set();

function notifyEnabled() {
  const uid = actor().uid;
  return !!uid && localStorage.getItem(notifyOnKey(uid)) === '1';
}
function notifySeen() {
  return Number(localStorage.getItem(notifySeenKey(actor().uid)) || 0) || 0;
}
function currentActivity() {
  if (!notifyEnabled()) return [];
  const matches = [...(app.matches || []), ...(app.history || [])];
  return activityNotices(app.log, { uid: actor().uid, since: notifySeen(), matches });
}
function markActivitySeen(items) {
  const uid = actor().uid;
  if (!uid) return;
  const max = (items || []).reduce((top, item) => Math.max(top, Number(item.at) || 0), notifySeen());
  localStorage.setItem(notifySeenKey(uid), String(max || Date.now()));
}
function openActivity(items) {
  markActivitySeen(items);
  paintActivity();
  const shown = items.slice(0, 12);
  const more = items.length - shown.length;
  openSheet(`
    <h3>Notificaciones</h3>
    <ul class="activity-list" id="activity-list">${shown.map((item) => `<li>${esc(activityNoticeText(item))}</li>`).join('')}</ul>
    ${more > 0 ? `<p class="hint">Y ${more} más en Registro.</p>` : ''}
    <div class="sheet-actions"><button type="button" class="btn" data-close>Listo</button></div>`);
}
function pingActivity(items) {
  if (!notifyEnabled() || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  const fresh = items.filter((item) => Number(item.at) > activityOpenedAt && !activityPinged.has(item.id));
  fresh.slice(0, 3).forEach((item) => {
    activityPinged.add(item.id);
    const body = activityNoticeText(item);
    const title = 'Mis Partidos';
    const tag = `f7c-act-${item.id || item.at}`;
    const icon = 'icons/icon-192.png';
    const badge = 'icons/badge-mono.png';
    const fallback = () => { try { new Notification(title, { body, tag, icon }); } catch { /* el navegador no muestra avisos */ } };
    const ready = navigator.serviceWorker?.ready;
    if (ready && typeof ready.then === 'function') ready.then((reg) => reg.showNotification(title, { body, tag, icon, badge })).catch(fallback);
    else fallback();
  });
}
function paintActivity() {
  if (!activityOpenedAt) activityOpenedAt = Date.now();
  const banner = $('#activity-banner');
  if (!banner) return;
  const items = currentActivity();
  pingActivity(items);
  if (!items.length) {
    banner.hidden = true;
    banner.onclick = null;
    banner.textContent = '';
    return;
  }
  banner.hidden = false;
  banner.textContent = items.length === 1 ? activityNoticeText(items[0]) : `${items.length} novedades de otros organizadores`;
  banner.onclick = () => openActivity(items);
}

function fireReminderNotification(m) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  try {
    const n = new Notification(REMINDER_BANNER, {
      body: `${capitalize(labelDate(m.date))} · ${m.time || '--:--'} hs. Este aviso solo aparece si la app está abierta.`,
      tag: `f7c-remind-${m.id}`,
    });
    n.onclick = () => {
      window.focus();
      location.hash = `#/partido/${encodeURIComponent(m.id)}`;
      const fresh = matchById(m.id);
      if (fresh) openReminders(fresh);
    };
  } catch (e) { console.warn(e); }
}
let pendingRender = false;
let fixingOverflow = false;
const overflowTried = new Set();
async function fixOverflow() {
  if (!app.session?.user) return;
  if (fixingOverflow || !app.store) return;
  if (app.pendingWrites || app.fromCache) return;
  const patches = [];
  // v302: las filas de cada partido se agrupan una sola vez (antes, un filtro de todos los jugadores por partido).
  const byMatch = new Map();
  for (const p of app.players) {
    const list = byMatch.get(p.matchId);
    if (list) list.push(p);
    else byMatch.set(p.matchId, [p]);
  }
  for (const m of app.matches) {
    const all = byMatch.get(m.id) || [];
    // v336: playerCount cuenta solo a los que ocupan lugar.
    const spots = all.filter(occupiesSpot).length;
    const expected = Number.isInteger(m.playerCount) ? (m.playerCount === spots ? all.length : -1) : all.length;
    // v334: un grupo de invitados pendiente no se separa solo: lo decide el organizador.
    const pendingGroup = new Set();
    for (const p of all) {
      if (p.selfGuest === true && p.tentative === true && p.waiting !== true && p.invitedBy) {
        pendingGroup.add(p.id);
        if (all.some((h) => h.id === p.invitedBy && isSelfPending(h))) pendingGroup.add(p.invitedBy);
      }
    }
    if (pendingGroup.size && expected === all.length) patches.push(...overflowPatches(all.filter((p) => !pendingGroup.has(p.id)), capOf(m)));
    else patches.push(...overflowPatches(all, capOf(m), { expectedCount: expected }));
  }
  const fresh = patches.filter((patch) => !overflowTried.has(patch.id));
  if (!fresh.length) return;
  for (const patch of fresh) overflowTried.add(patch.id);
  fixingOverflow = true;
  try {
    for (const patch of fresh) await app.store.updatePlayer(patch.id, { waiting: true, waitOrder: patch.waitOrder, rosterAt: null });
  } catch (e) { console.error(e); }
  finally { fixingOverflow = false; }
}

function consumeOweScroll() {
  const top = app.oweReturnScroll;
  if (top == null) return;
  app.oweReturnScroll = null;
  const apply = () => {
    const scroller = document.scrollingElement;
    if (scroller && scroller.scrollTop !== top) scroller.scrollTop = top;
  };
  apply();
  requestAnimationFrame(() => { apply(); requestAnimationFrame(apply); });
}
function openOwePayment(match, player) {
  if (!app.oweOpen) app.oweOpen = new Set();
  app.oweOpen.add(match.id);
  const hash = location.hash;
  app.oweReturnScroll = document.scrollingElement?.scrollTop || 0;
  openPaymentForm(match, player, {
    returnTo: () => {
      if (!app.oweOpen) app.oweOpen = new Set();
      app.oweOpen.add(match.id);
      if (location.hash !== hash) location.hash = hash;
      if (sheet.open) closeSheet();
      else consumeOweScroll();
    },
  });
}
sheet.addEventListener('close', () => {
  restoreTabs();
  placeBars();
  app.refreshPaySheet = null;
  app.refreshSwapSheet = null;
  pendingRender = false;
  render();
  consumeOweScroll();
  // El formulario cerrado no puede dejar ids repetidos (notas del menú y de la ficha).
  // Se vacía después: si en este mismo turno se abre otra hoja, no hay que pisarla.
  queueMicrotask(() => {
    if (sheet.open) return;
    restoreTabs();
    const body = sheet.querySelector('.sheet-body');
    if (body) body.remove();
  });
});

const MAIN_TABS = ['home', 'roster', 'history', 'stats', 'registro'];
function swipeTab() {
  const r = route();
  if (r.name === 'pending' || r.name === 'home') return 'home';
  if (r.name === 'roster' || r.name === 'history' || r.name === 'registro') return r.name;
  if (r.name === 'stats' && !r.id) return 'stats';
  return '';
}
function horizontalScroller(node) {
  const view = $('#view');
  let el = node instanceof Element ? node : null;
  while (el && el !== view) {
    const style = getComputedStyle(el);
    const ox = style.overflowX;
    if ((ox === 'auto' || ox === 'scroll') && el.scrollWidth > el.clientWidth + 2) return true;
    el = el.parentElement;
  }
  return false;
}
function swipeBlocked(target, x) {
  if (document.getElementById('sheet')?.open || document.getElementById('ask')?.open) return true;
  if (!swipeTab()) return true;
  if (x <= 20 || x >= window.innerWidth - 20) return true;
  const el = target instanceof Element ? target : null;
  if (!el || el.closest('.topstack, #tabbar, #tab-slot')) return true;
  if (el.closest('input, textarea, select, [role="slider"]')) return true;
  if (horizontalScroller(el)) return true;
  return false;
}
function goSwipeTab(delta) {
  const current = swipeTab();
  const index = MAIN_TABS.indexOf(current);
  const next = index + delta;
  if (index < 0 || next < 0 || next >= MAIN_TABS.length) return;
  const view = $('#view');
  if (view) {
    view.classList.remove('swipe-next', 'swipe-prev');
    void view.offsetWidth;
    view.classList.add(delta > 0 ? 'swipe-next' : 'swipe-prev');
  }
  location.hash = hashForTab(MAIN_TABS[next]);
}
if (navigator.serviceWorker) {
  navigator.serviceWorker.addEventListener('message', (event) => {
    // v297: aviso que llegó con la pestaña a la vista (Firebase no lo muestra solo).
    // v297: con la app a la vista, además del aviso del sistema, el mismo texto en un cartel adentro de la app.
    const push = foregroundPushPayload(event.data);
    if (push) {
      showForegroundPush(event.data).catch(() => {});
      const text = foregroundPushText(push);
      if (text) toast(text, 4500);
      return;
    }
    const url = String(event.data?.url || '');
    const hash = url.includes('#') ? url.slice(url.indexOf('#')) : '';
    if (hash.startsWith('#/')) location.hash = hash;
  });
}

function bindTabSwipe() {
  if (document.body.dataset.swipe) return;
  document.body.dataset.swipe = '1';
  let gesture = null;
  document.addEventListener('touchstart', (event) => {
    if (event.touches.length !== 1) { gesture = null; return; }
    const touch = event.touches[0];
    if (swipeBlocked(event.target, touch.clientX)) { gesture = null; return; }
    gesture = { x: touch.clientX, y: touch.clientY };
  }, { passive: true });
  document.addEventListener('touchmove', (event) => {
    if (!gesture || event.touches.length !== 1) return;
    const dx = event.touches[0].clientX - gesture.x;
    const dy = event.touches[0].clientY - gesture.y;
    if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.5 && event.cancelable) event.preventDefault();
  }, { passive: false });
  document.addEventListener('touchend', (event) => {
    if (!gesture) return;
    const touch = event.changedTouches[0];
    const dx = touch.clientX - gesture.x;
    const dy = touch.clientY - gesture.y;
    gesture = null;
    if (Math.abs(dx) <= 60 || Math.abs(dx) <= Math.abs(dy) * 1.5) return;
    if (event.cancelable) event.preventDefault();
    goSwipeTab(dx < 0 ? 1 : -1);
  }, { passive: false });
  document.addEventListener('touchcancel', () => { gesture = null; });
}
bindTabSwipe();

boot().catch((e) => { console.error(e); showError('Error al iniciar la app: ' + e.message); });

/* ================= v334: invitados en el Autoservicio ================= */
const sgDrafts = new Map();
function sgDraft(matchId) {
  if (!sgDrafts.has(matchId)) sgDrafts.set(matchId, { names: [], open: false, errors: [], suggest: null, limitHit: false });
  return sgDrafts.get(matchId);
}
/* v342: lo que ve el jugador de cada invitado. draft.names guarda el nombre completo. */
let sgLabelCache = null;
function sgLabels() {
  const book = app.selfGuestBook || [];
  const raw = app.selfGuestMeta || null;
  const rows = app.selfGuests || [];
  const typedNow = [];
  for (const d of sgDrafts.values()) d.names.forEach((n, i) => { if (!d.picks?.[i] && String(n || '').trim() && !(d.suggest?.mode === 'type' && d.suggest.index === i)) typedNow.push(n); });
  const key = JSON.stringify([book, raw, rows.map((r) => [r.id, r.name, r.shortName || '', r.selfGuest === true]), typedNow]);
  if (sgLabelCache?.key === key) return sgLabelCache;
  const view = guestBookView(book, raw, rows);
  const entries = [];
  const byKey = new Map();
  const add = (e) => { const k = e.key || view.keyOf(e.name); if (k && !byKey.has(k)) { const x = { ...e, key: k }; byKey.set(k, x); entries.push(x); } };
  for (const e of view.entries) add(e);
  for (const n of typedNow) add({ name: n, short: false });
  sgLabelCache = { key, view, meta: view.meta, byKey, labels: guestLabels(entries) };
  return sgLabelCache;
}
function sgLabel(name) {
  const c = sgLabels();
  return c.labels.get(c.view.keyOf(name)) || name;
}
function sgRowLabel(p) {
  const c = sgLabels();
  const k = c.view.keyOf(p.name);
  if (c.labels.has(k)) return c.labels.get(k);
  return guestLabels([guestEntry(p.name, c.meta, p)]).get(k) || p.name;
}
function sgShown(d, i) {
  return d.picks?.[i] ? sgLabel(d.names[i]) : d.names[i];
}
function sgAllPlayers() {
  const extra = app.selfGuests || [];
  const ids = new Set(extra.map((g) => g.id));
  return [...(app.players || []).filter((p) => !ids.has(p.id)), ...extra];
}
function sgGroupFor(matchId, rosterId) {
  const groups = app.selfGuestGroups || {};
  return groups[matchId] || groups[`${matchId}|${rosterId}`] || null;
}
let sgLoading = false;
let sgLoadedFor = '';
let sgWatchTimer = 0;
let sgLoadFailed = false;
let sgWatchKey = '';
function sgEnsureLoaded(person) {
  if (!app.store?.loadSelfGuests || sgLoading || !person?.id) return;
  const org = route().share ? (app.store?.shareOrganizer?.(route().share) || null) : null;
  const key = `${person.id}|${org?.uid || ''}|${(app.players || []).map((p) => p.id + '@' + p.matchId + (p.tentative ? 1 : 0) + (p.waiting ? 1 : 0)).join(',')}|${(app.matches || []).map((m) => m.id + ':' + m.playerCount + ':' + m.updatedAt).join(',')}`;
  if (sgLoadedFor === key) return;
  sgLoading = true;
  sgLoadFailed = false;
  sgLoadedFor = key;
  Promise.resolve(app.store.loadSelfGuests(person.id, org?.uid || '')).then((res) => {
    const before = JSON.stringify([app.selfGuestGroups, app.selfGuests, app.selfGuestBook, app.selfGuestMeta]);
    const metaBefore = JSON.stringify(app.selfGuestMeta || null);
    const rowsBefore = JSON.stringify([app.selfGuestGroups || {}, app.selfGuests || []]);
    app.selfGuestGroups = res?.groups || {};
    app.selfGuests = res?.guests || [];
    app.selfGuestBook = res?.book || [];
    app.selfGuestMeta = res?.meta || null;
    const wk = app.selfGuests.map((g) => g.id).sort().join(',');
    if (wk !== sgWatchKey) {
      sgWatchKey = wk;
      app.store.watchSelfGuests?.(app.selfGuests, () => {
        clearTimeout(sgWatchTimer);
        sgWatchTimer = setTimeout(() => { sgLoadedFor = ''; sgEnsureLoaded(person); }, 400);
      });
    }
    if (JSON.stringify([app.selfGuestGroups, app.selfGuests, app.selfGuestBook, app.selfGuestMeta]) !== before) {
      // v341: si solo llegaron nombres, se actualizan las flechas sin tocar lo que se escribe.
      if (JSON.stringify([app.selfGuestGroups, app.selfGuests]) === rowsBefore && (!app.selfGuests.length || metaBefore === JSON.stringify(app.selfGuestMeta || null)) && sgRefreshForms(person)) return;
      render();
    }
  }).catch(() => { sgLoadedFor = ''; sgLoadFailed = true; }).finally(() => {
    sgLoading = false;
    if (!sgLoadFailed) sgEnsureLoaded(person);
  });
}
function sgLimitFor(match) {
  return effectiveGuestLimit(match, guestLimitFrom(app.signupLimit || null));
}
function sgStatusOf(p) {
  if (p.waiting === true) return { cls: 'wait', text: 'En lista de espera', btn: 'Cancelar' };
  if (p.tentative === true) return { cls: 'pending', text: 'A confirmar', btn: 'Cancelar' };
  return { cls: 'confirmed', text: confirmedLabel(p), btn: p.invitedBy ? 'Bajar' : 'Bajarme' };
}
function sgLocked(p, match) {
  if (p.tentative === true || p.waiting === true) return false;
  return toEpoch(match?.date, match?.time) - Date.now() <= 4 * 3600e3;
}
function sgOwnGuests(match, person) {
  // Solo los invitados propios: nunca se compara con jugadores de otros.
  const all = sgAllPlayers();
  const host = all.find((p) => p.matchId === match.id && p.rosterId === person?.id && !p.invitedBy);
  return host ? guestsOfHost(all, host) : [];
}
const SG_ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
const sgArrowLabel = (open) => (open ? 'Cerrar la lista' : 'Ver invitados anteriores');
function sgHasArrow(match, draft, i, person) {
  if (!match) return false;
  const { book, keyOf, takenNamesFor } = sgLabels().view;
  if (!book.length) return false;
  const own = [...sgOwnGuests(match, person), ...takenNamesFor(match.id)];
  return guestPickAvailable({ book, names: draft.names, index: i, own, keyOf });
}
function sgArrowHtml(match, draft, i, person, open) {
  if (!sgHasArrow(match, draft, i, person)) return '';
  return `<button type="button" class="search" data-sg-search="${i}" data-match="${esc(match.id)}" aria-label="${sgArrowLabel(open)}" aria-expanded="${open ? 'true' : 'false'}">${SG_ARROW}</button>`;
}
function sgSuggestHtml(match, draft, i, person) {
  const c = sgLabels();
  const book = c.view.book;
  if (!book.length || !match) return '';
  const { keyOf, takenNamesFor } = c.view;
  const own = [...sgOwnGuests(match, person), ...takenNamesFor(match.id)];
  if (!guestPickAvailable({ book, names: draft.names, index: i, own, keyOf })) return '';
  const mode = draft.suggest.mode;
  const alias = (n) => { const k = keyOf(n); const e = c.byKey.get(k); return [c.labels.get(k) || n, ...(e?.short ? [e.nick] : []), ...c.view.aliasesOf(n)]; };
  const list = guestPickList({ book, names: draft.names, index: i, own, mode, alias, keyOf });
  list.sort((a, b) => foldGuestName(sgLabel(a)).localeCompare(foldGuestName(sgLabel(b)), 'es'));
  if (!list.length) return '';
  const items = list.map((n) => `<li><button type="button" class="sg-pick-item" data-sg-pick="${esc(n)}" data-sg-index="${i}" data-match="${esc(match.id)}">${esc(sgLabel(n))}</button></li>`).join('');
  return `<div class="hitbox sg-pick">${mode === 'all' ? `<p class="sg-pick-title">${esc(GUEST_PICK_TITLE)}</p>` : ''}<ul class="sg-pick-list">${items}</ul></div>`;
}
function sgLabelHtml(label) {
  return '<span>' + esc(label).replace(/ con (\d+) /, ' <span class="sg-nw">con $1</span> ') + '</span>';
}
function sgAddLink(match, label) {
  return `<button type="button" class="sg-link" data-sg-plus data-match="${esc(match.id)}">${esc(label)}</button>`;
}
function sgFormHtml(match, draft, { limit, existing, laterLabel = '', person = null }) {
  const rows = draft.names.map((name, i) => {
    const bad = draft.errors[i] ? ' bad' : '';
    const sug = draft.suggest && draft.suggest.index === i ? sgSuggestHtml(match, draft, i, person) : '';
    const label = `Nombre del invitado ${i + 1}`;
    return `<div class="friend-row sg-row" data-sg-row="${i}">
      <div class="name-wrap${bad}${sug ? ' open' : ''}"><input class="friend-name" type="text" maxlength="60" autocomplete="off" autocapitalize="words" data-sg-name="${i}" data-match="${esc(match.id)}" value="${esc(sgShown(draft, i))}" placeholder="${label}" aria-label="${label}" aria-required="true">${sgArrowHtml(match, draft, i, person, !!sug)}</div>
      ${sug}
      ${draft.errors[i] ? `<p class="self-error" role="alert">${esc(GUEST_NAME_REQUIRED_TEXT)}</p>` : ''}
      <button type="button" class="gx" data-sg-remove="${i}" data-match="${esc(match.id)}" aria-label="Sacar invitado ${i + 1}">×</button>
    </div>`;
  }).join('');
  const atLimit = existing + draft.names.length >= limit;
  const more = draft.limitHit || atLimit ? `<p class="sg-limit">${esc(GUEST_LIMIT_TEXT)}</p>` : sgAddLink(match, '+ Agregar otro invitado');
  const later = laterLabel ? `<button type="button" class="btn primary self-btn sg-fix" data-sg-submit data-match="${esc(match.id)}">${esc(laterLabel)}</button>` : '';
  return `<div class="sg-form" data-match="${esc(match.id)}">
    ${rows}
    <div class="sg-more">${more}${later}</div>
  </div>`;
}
function sgPayHtml(host, guests, match, hostLabel = '') {
  const show = selfPayShow();
  if (show?.pending !== true) return '';
  const owes = (p) => confirmedTitular(p) && selfPayLines(p, match, { paid: false, process: false, partial: true, pending: true, promo: false }).some((l) => l.cls === 'due');
  const people = [host, ...guests].filter(owes);
  const dueOf = (p) => {
    const stored = Number(p.dueAmount);
    const due = Number.isFinite(stored) && stored >= 0 ? stored : Number(priceOfMatch(match, null)) || 0;
    const received = paymentParts(p).received || 0;
    return Math.max(0, due - received);
  };
  const lines = people.map((p) => ({ name: p.id === host.id && hostLabel ? hostLabel : (p.id === host.id ? p.name : sgRowLabel(p)), due: dueOf(p) })).filter((l) => l.due > 0);
  if (!lines.length) return '';
  const total = lines.reduce((s, l) => s + l.due, 0);
  return `<div class="sg-pay"><div class="payline total self-pay due"><span>Total pendiente de pago</span><span>${esc(formatARS(total))}</span></div>${lines.map((l) => `<div class="payline"><span>${esc(l.name)}</span><span>${esc(formatARS(l.due))}</span></div>`).join('')}</div>`;
}
/**
 * Devuelve null para la tarjeta sin invitados, o { html, keepStatus, keepControl, control }.
 * v335: «+ Agregar invitados» debajo de la fecha; el botón de anotarse queda a la derecha.
 */
function sgCard(person, row, organizer) {
  if (!person?.id || app.store?.selfGuestJoin == null || (app.session?.user && app.store.actor?.uid)) return null;
  sgEnsureLoaded(person);
  if (!app.signupLimit && app.store?.loadSignupLimit && !app.sgLimitLoading) {
    app.sgLimitLoading = true;
    Promise.resolve(app.store.loadSignupLimit()).then((limit) => { app.signupLimit = limit; render(); }).catch(() => {});
  }
  const { match, player, action } = row;
  const all = sgAllPlayers();
  const group = sgGroupFor(match.id, person.id);
  const brake = group?.brake === true;
  const organizerName = organizer?.name || '';
  const limit = sgLimitFor(match);
  const brakeHtml = `<p class="sg-limit brake">${esc(GUEST_BRAKE_TEXT)}</p>`;
  if (!player) {
    if (action !== 'join' && action !== 'wait') return null;
    if (brake) return { html: `<div class="sg-body">${brakeHtml}</div>`, keepStatus: true, keepControl: true };
    if (limit <= 0) return null;
    const d = sgDraft(match.id);
    if (!d.names.length) return { html: `<div class="sg-body">${sgAddLink(match, '+ Agregar invitados')}</div>`, keepStatus: true, keepControl: true };
    const control = `<button type="button" class="btn primary self-btn" data-sg-submit data-match="${esc(match.id)}">${sgLabelHtml(guestSignupLabel(d.names.length, action === 'wait'))}</button>`;
    return { html: `<div class="sg-body">${sgFormHtml(match, d, { limit, existing: 0, person })}</div>`, keepStatus: true, keepControl: true, control };
  }
  const guests = guestsOfHost(all, player).sort((a, b) => (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0) || String(a.id).localeCompare(String(b.id)));
  const hostPending = player.tentative === true && player.waiting !== true;
  const draft = sgDrafts.get(match.id);
  const guestPending = guests.some((g) => g.tentative === true && g.waiting !== true);
  if (!guests.length && !brake && (hostPending || player.noPlay === true || (action !== 'cancel' && action !== 'locked') || limit <= 0)) return null;
  const hostLabel = `${signupGreetingName(person)} (yo)`;
  let html = '';
  if (guests.length) {
    const people = [player, ...guests].map((p) => {
      const st = sgStatusOf(p);
      const locked = sgLocked(p, match);
      const isHost = p.id === player.id;
      const btn = locked ? '' : `<button type="button" class="btn self-btn" data-sg-drop="${esc(p.id)}" data-match="${esc(match.id)}" data-host="${isHost ? '1' : '0'}">${st.btn}</button>`;
      return `<div class="person"><div class="person-main"><div class="person-name">${esc(isHost ? hostLabel : sgRowLabel(p))}</div><p class="self-status ${st.cls}">${esc(st.text)}</p></div>${btn}</div>`;
    }).join('');
    if (hostPending) html += `<p class="self-status pending group-status">${esc(pendingConfirmLabel(organizerName))}</p>`;
    html += `<div class="people">${people}</div>`;
  }
  if (!hostPending && !guestPending) {
    if (brake) html += brakeHtml;
    else if (limit > 0 && player.noPlay !== true) {
      if (guests.length >= limit) html += `<p class="sg-limit">${esc(GUEST_LIMIT_TEXT)}</p>`;
      else if (draft?.names.length) {
        html += sgFormHtml(match, draft, { limit, existing: guests.length, laterLabel: laterGuestLabel(draft.names.length), person });
      } else html += sgAddLink(match, '+ Agregar invitados');
    }
  }
  if (guests.length && player.tentative !== true && player.waiting !== true) html += sgPayHtml(player, guests, match, hostLabel);
  return { html: `<div class="sg-body">${html}</div>`, keepStatus: !guests.length, keepControl: !guests.length };
}

async function sgSubmit(person, matchId) {
  const match = matchById(matchId);
  const draft = sgDrafts.get(matchId);
  if (!match || !draft || selfSignupBusy) return;
  if (!draft.names.length) {
    // Sin invitados: anotarse como siempre.
    const btn = document.querySelector(`#self-list [data-match="${CSS.escape(matchId)}"]`);
    selfSignupBusy = true;
    try {
      const rows = selfSignupRows({ person, matches: [match], players: app.players, now: Date.now() });
      const waiting = rows[0]?.action === 'wait';
      await app.store.selfJoin(match, person, { waiting, organizer: route().share ? (app.store?.shareOrganizer?.(route().share) || null) : null });
      sgDrafts.delete(matchId);
    } catch (e) {
      app.selfSignupError = { matchId, text: selfSignupFailureText(e?.code === 'match-full' ? 'join' : 'join', e) };
    } finally { selfSignupBusy = false; renderPlayerSignup(person); }
    void btn;
    return;
  }
  draft.errors = draft.names.map((n) => !String(n || '').trim());
  if (draft.errors.some(Boolean)) { renderPlayerSignup(person); return; }
  selfSignupBusy = true;
  app.selfSignupError = null;
  try {
    const typed = draft.names.filter((n, i) => !draft.picks?.[i]);
    const links = draft.names.map((_, i) => (draft.picks?.[i] && draft.links?.[i]) || '');
    await app.store.selfGuestJoin(match, person, draft.names, { organizer: route().share ? (app.store?.shareOrganizer?.(route().share) || null) : null, typed, links });
    sgDrafts.delete(matchId);
    sgLoadedFor = '';
  } catch (e) {
    app.selfSignupError = { matchId, text: e?.code === 'match-full' ? 'No se pudo anotar' : selfSignupFailureText('join', e) };
  } finally {
    selfSignupBusy = false;
    renderPlayerSignup(person);
  }
}

async function sgDrop(person, playerId, isHost) {
  const all = sgAllPlayers();
  const target = all.find((p) => p.id === playerId);
  if (!target || selfSignupBusy) return;
  if (isHost) {
    const guests = guestsOfHost(all, target);
    if (guests.length) {
      ask.classList.add('sg-ask');
      const ok = await askConfirm(`Si te bajás, se bajan también tus ${guests.length} invitado${guests.length === 1 ? '' : 's'}`, { danger: true, okText: 'Bajarme' });
      ask.classList.remove('sg-ask');
      if (!ok) return;
    }
  }
  selfSignupBusy = true;
  try {
    if (isHost && !guestsOfHost(all, target).length) await app.store.selfCancel(playerId);
    else await app.store.selfGuestDrop(playerId);
    sgLoadedFor = '';
    app.selfSignupError = null;
  } catch (e) {
    sgLoadedFor = '';
    app.selfSignupError = { matchId: target.matchId, text: selfSignupFailureText('cancel', e) };
  } finally {
    selfSignupBusy = false;
    renderPlayerSignup(person);
  }
}

function sgFocusedField() {
  const el = document.activeElement;
  if (!el?.matches?.('#self-list input[data-sg-name]')) return null;
  return { matchId: el.dataset.match, index: el.dataset.sgName, start: el.selectionStart, end: el.selectionEnd };
}
function sgRestoreFocus(f) {
  if (!f) return;
  const el = document.querySelector(`#self-list input[data-sg-name="${f.index}"][data-match="${CSS.escape(f.matchId)}"]`);
  if (!el) return;
  el.focus({ preventScroll: true });
  try { el.setSelectionRange(f.start, f.end); } catch { /* no texto */ }
}
let sgRefresher = null;
function sgRefreshForms(person) {
  const list = document.querySelector('#self-list');
  if (!list || !sgRefresher || sgRefresher.list !== list || sgRefresher.person !== person?.id) return false;
  sgRefresher.run();
  return true;
}
let sgArrowTap = null;
let sgPickTap = null;
let sgPicked = null;
let sgDirty = false;
function bindSelfGuests(person) {
  const list = $('#self-list');
  if (!list || !person) return;
  const rerender = (focus) => {
    // v338: lo escrito cambió la pantalla sin pasar por replaceView; hay que repintar igual.
    if (sgDirty) { sgDirty = false; viewHtml = ''; }
    renderPlayerSignup(person);
    if (focus) {
      const el = document.querySelector(focus);
      if (el) { el.focus(); const n = el.value?.length || 0; try { el.setSelectionRange(n, n); } catch { /* no texto */ } }
    }
  };
  // v338: suelta el foco antes de escribir el nombre, para que lo que mande el teclado al cerrarse llegue antes.
  const pickName = ({ matchId, index, name }) => {
    const d = sgDrafts.get(matchId);
    if (!d || !name || !(index >= 0 && index < d.names.length)) return;
    const active = document.activeElement;
    if (active?.matches?.('input[data-sg-name]')) active.blur();
    d.names[index] = name;
    (d.picks ||= [])[index] = true;
    (d.links ||= [])[index] = sgLabels().view.rosterIdOf(name);
    d.suggest = null;
    sgPicked = { matchId, index, name: sgShown(d, index) };
    viewHtml = '';
    rerender();
  };
  let pendingList = null;
  const paintRow = (input) => {
    const d = sgDraft(input.dataset.match);
    const i = Number(input.dataset.sgName);
    const row = input.closest('.sg-row');
    const wrap = input.closest('.name-wrap');
    if (!row || !wrap) return;
    const match = matchById(input.dataset.match);
    if (d.picks?.[i]) { const shown = sgShown(d, i); if (input.value !== shown) input.value = shown; }
    const html = d.suggest && d.suggest.index === i ? sgSuggestHtml(match, d, i, person) : '';
    const box = row.querySelector('.hitbox');
    if (!(box && html && box.sgHtml === html)) {
      box?.remove();
      if (html) {
        wrap.insertAdjacentHTML('afterend', html);
        wrap.nextElementSibling.sgHtml = html;
      }
      wrap.classList.toggle('open', !!html);
    }
    const arrow = wrap.querySelector('[data-sg-search]');
    const want = sgHasArrow(match, d, i, person);
    if (arrow && !want) arrow.remove();
    else if (!arrow && want) wrap.insertAdjacentHTML('beforeend', sgArrowHtml(match, d, i, person, !!html));
    else if (arrow) {
      arrow.setAttribute('aria-expanded', html ? 'true' : 'false');
      arrow.setAttribute('aria-label', sgArrowLabel(!!html));
    }
  };
  const paintList = () => {
    for (const input of list.querySelectorAll('input[data-sg-name]')) paintRow(input);
  };
  sgRefresher = { list, person: person.id, run: () => { sgDirty = true; paintList(); } };
  // v341: una sola lista abierta a la vez.
  const setSuggest = (matchId, next) => {
    for (const [id, other] of sgDrafts) if (id !== matchId) other.suggest = null;
    sgDraft(matchId).suggest = next;
    sgDirty = true;
  };
  const listOpen = (matchId, i) => {
    const d = sgDraft(matchId);
    return !!d.suggest && d.suggest.index === i && !!sgSuggestHtml(matchById(matchId), d, i, person);
  };
  const toggleList = ({ matchId, index, open }) => {
    const d = sgDrafts.get(matchId);
    if (!d || !(index >= 0 && index < d.names.length)) return;
    setSuggest(matchId, open ? null : { index, mode: 'all' });
    paintList();
  };
  sgArrowTap ||= createGuestPickTap({
    win: window, doc: document, selector: '[data-sg-search]',
    read: (btn) => ({ matchId: btn.dataset.match, index: Number(btn.dataset.sgSearch), open: btn.getAttribute('aria-expanded') === 'true' }),
  });
  sgArrowTap.bind(list, toggleList, () => {
    if (pendingList?.isConnected) paintList();
    pendingList = null;
  });
  sgPickTap ||= createGuestPickTap({ win: window, doc: document });
  sgPickTap.bind(list, pickName, () => {
    const input = pendingList;
    pendingList = null;
    if (input?.isConnected) paintList(input);
  });
  // El usuario vuelve al campo: lo que escriba de nuevo vale.
  const release = (event) => {
    if (sgPicked && event.target?.closest?.('input[data-sg-name]')) sgPicked = null;
  };
  list.addEventListener('focusin', release);
  list.addEventListener('pointerdown', release);
  list.addEventListener('keydown', release);
  list.addEventListener('click', (event) => {
    const t = event.target.closest('button');
    if (!t) return;
    const matchId = t.dataset.match;
    if (t.matches('[data-sg-plus]')) {
      const d = sgDraft(matchId);
      const match = matchById(matchId);
      const host = sgAllPlayers().find((p) => p.matchId === matchId && p.rosterId === person.id && !p.invitedBy);
      const existing = host ? guestsOfHost(sgAllPlayers(), host).length : 0;
      if (existing + d.names.length >= sgLimitFor(match)) { d.limitHit = true; rerender(); return; }
      d.names.push(''); d.limitHit = false; d.errors = [];
      rerender(`input[data-sg-name="${d.names.length - 1}"][data-match="${CSS.escape(matchId)}"]`);
    } else if (t.matches('[data-sg-remove]')) {
      const d = sgDraft(matchId);
      d.names.splice(Number(t.dataset.sgRemove), 1); d.picks?.splice(Number(t.dataset.sgRemove), 1); d.links?.splice(Number(t.dataset.sgRemove), 1); d.limitHit = false; d.errors = []; d.suggest = null;
      rerender();
    } else if (t.matches('[data-sg-search]')) {
      const i = Number(t.dataset.sgSearch);
      toggleList({ matchId, index: i, open: listOpen(matchId, i) });
    } else if (t.matches('[data-sg-pick]')) {
      pickName({ matchId, index: Number(t.dataset.sgIndex), name: t.dataset.sgPick });
    } else if (t.matches('[data-sg-submit]')) {
      void sgSubmit(person, matchId);
    } else if (t.matches('[data-sg-drop]')) {
      void sgDrop(person, t.dataset.sgDrop, t.dataset.host === '1');
    }
  });
  list.addEventListener('input', (event) => {
    const input = event.target.closest('input[data-sg-name]');
    if (!input || input.isConnected === false) return;
    const d = sgDraft(input.dataset.match);
    const i = Number(input.dataset.sgName);
    // v338: un input tardío del teclado no pisa el nombre recién elegido.
    if (sgPicked && sgPicked.matchId === input.dataset.match && sgPicked.index === i) {
      input.value = sgPicked.name;
      return;
    }
    // v341: un input que no cambia el texto no reabre ni cierra la lista.
    if (sgShown(d, i) === input.value) return;
    if (d.picks?.[i]) d.picks[i] = false;
    if (d.links?.[i]) d.links[i] = '';
    d.names[i] = input.value;
    if (d.errors[i] && input.value.trim()) d.errors[i] = false;
    setSuggest(input.dataset.match, input.value.trim() ? { index: i, mode: 'type' } : null);
    // Repinta solo la lista de sugerencias para no perder el foco.
    if (sgPickTap.active() || sgArrowTap.active()) pendingList = input;
    else paintList();
    if (input.value.trim()) input.closest('.name-wrap').classList.remove('bad');
  });
  list.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    const row = event.target.closest?.('.sg-row');
    const input = row?.querySelector('input[data-sg-name]');
    if (!input || !listOpen(input.dataset.match, Number(input.dataset.sgName))) return;
    event.preventDefault();
    setSuggest(input.dataset.match, null);
    paintList();
    input.focus();
  });
  list.addEventListener('compositionend', (event) => {
    const input = event.target.closest?.('input[data-sg-name]');
    if (!input || !sgPicked || sgPicked.matchId !== input.dataset.match || sgPicked.index !== Number(input.dataset.sgName)) return;
    input.value = sgPicked.name;
  });
}

var sgBooks;
function sgSyncBooks() {
  sgBooks ||= { key: null, timer: 0 };
  const st = app.store?.state;
  if (!app.session?.user || app.guestPlayer || !app.store?.syncGuestBooks || !st?.playersReady || !st.rosterReady || !st.rosterLocks) return;
  const today = todayISO();
  const key = actor().uid + '|' + (st.players || []).filter((p) => p.invitedBy).map((p) => p.id + '@' + p.invitedBy + '@' + p.name + '@' + (p.signedUpWith || '') + '@' + (p.shortName || '') + '@' + (p.rosterId || '')).sort().join(',')
    + '|' + (st.roster || []).map((r) => r.id + '@' + (r.name || '') + '@' + (r.shortName || '')).join(',')
    + '|' + JSON.stringify(st.rosterFriends || {})
    + '|' + (st.suspensions || []).filter((s) => s.ownerUid === actor().uid).map((s) => s.rosterId).sort().join(',')
    + '|' + (st.players || []).filter((p) => p && p.noPlay !== true && String(p.matchDate || '') >= today).map((p) => p.matchId + ':' + (p.rosterId || '') + ':' + (p.phoneKey || '')).sort().join(',');
  if (key === sgBooks.key) return;
  sgBooks.key = key;
  const tick = () => {
    if (app.store._gbBusy) { sgBooks.timer = setTimeout(tick, 2000); return; }
    void app.store.syncGuestBooks();
  };
  clearTimeout(sgBooks.timer);
  sgBooks.timer = setTimeout(tick, 3000);
}
var sgSync;
function sgSyncGroups() {
  sgSyncBooks();
  sgSync ||= { key: null, timer: 0 };
  if (!app.session?.user || app.guestPlayer || !app.store?.syncGuestGroups) return;
  const players = app.store.state?.players;
  if (!players) return;
  const key = players.filter((p) => p.invitedBy).map((p) => p.id + '@' + p.invitedBy + '@' + p.matchId + (p.hostRosterId || '')).sort().join(',') + '|' + (app.store.state.players || []).filter((p) => !p.invitedBy && p.rosterId && (p.selfSignup || app.store._sgSeen?.has(p.matchId + '__' + p.rosterId))).map((p) => p.id + '@' + p.matchId + '@' + (p.linkKey || '')).sort().join(',');
  if (key === sgSync.key) return;
  sgSync.key = key;
  const tick = () => {
    if (app.store._sgSyncing) { sgSync.timer = setTimeout(tick, 1500); return; }
    const today = todayISO();
    const ids = (app.store.state.matches || []).filter((m) => m && !m.cancelled && String(m.date || '') >= today).map((m) => m.id);
    if (!ids.length) { sgSync.key = null; return; }
    void app.store.syncGuestGroups(ids);
  };
  clearTimeout(sgSync.timer);
  sgSync.timer = setTimeout(tick, 1500);
}

/** v334: aceptar / rechazar / pasar a la espera un grupo de invitados, todo junto. */
let sgAnswering = false;
let sgPopup = null;
async function sgOrganizerAction(kind, ids, hostId) {
  if (sgAnswering || !ids.length) return;
  const gone = () => { toast('Este pedido ya cambió.'); render(); };
  const rows = ids.map((id) => app.players.find((p) => p.id === id)).filter(Boolean);
  if (rows.length !== ids.length || rows.some((p) => !isSelfPending(p))) return gone();
  if (rows.some((p) => !canConfirmSpot(p, actor().uid))) return;
  const host = app.players.find((p) => p.id === hostId) || null;
  sgAnswering = true;
  try {
    if (kind === 'reject' && !(await askConfirm(rows.length > 1 ? '¿Seguro que los rechazás a todos?' : '¿Seguro que lo rechazás?'))) return;
    const match = knownMatches().find((item) => item.id === rows[0].matchId) || null;
    const me = actor();
    const credits = {};
    // v335: un solo WhatsApp al anfitrión con todos los aceptados.
    const popup = kind === 'accept' && host && match ? window.open('', '_blank') : null;
    if (popup) popup.opener = null;
    sgPopup = popup;
    const owners = {};
    const before = app.players;
    if (kind === 'reject') {
      for (const p of rows) {
        const fresh = app.players.find((x) => x.id === p.id) || p;
        const org = creditOrganizerOf(fresh);
        const owner = host ? rejectCreditBeneficiary(fresh, host) : fresh;
        owners[p.id] = owner;
        credits[p.id] = {
          auto: org?.uid ? { personKey: personKey(fresh, app.players), organizerUid: org.uid, organizerName: org.name || app.who || '', name: fresh.name, rosterId: fresh.rosterId || '' } : null,
          paid: { personKey: creditKeyFor(owner, me.uid) || personKey(owner, app.players), organizerUid: me.uid, organizerName: me.name || app.who || '', name: owner.name || '', rosterId: owner.rosterId || '' },
        };
      }
    }
    const msg = kind === 'accept' ? 'Aceptado' : (kind === 'wait' ? 'Pasaron a la lista de espera' : 'Rechazado');
    const done = await run(app.store.answerGuestGroup(kind, rows.map((p) => p.id), host, kind === 'reject' ? credits : null).then((r) => r || {}, async (e) => {
      if (e?.code === 'group-full') {
        const free = Number(e.free) || 0;
        toast('Son ' + rows.length + ' y ' + (free === 1 ? 'queda 1 lugar' : 'quedan ' + free + ' lugares') + '.');
        render();
        return false;
      }
      if (e?.code === 'group-changed' || (isPermissionDenied(e) && !(await app.store.guestGroupStillPending?.(ids)))) {
        gone();
        return false;
      }
      throw e;
    }));
    if (!done) return;
    if (kind === 'reject') {
      for (const c of done.credited || []) {
        await app.store.recordCreditLoad({ match, player: { ...(owners[c.id] || {}), creditTo: me.name || app.who || '' }, amount: c.amount, solo: true }).catch(() => {});
      }
      if (host && rows.some((p) => p.id === host.id) && rows.length > 1) {
        for (const p of rows) { try { await retargetPromoAfterExit(p); } catch { /* la baja ya quedó */ } }
      }
    }
    if (kind === 'wait') {
      // Igual que «Bajar a lista de espera»: la promo se acomoda como si esa fila saliera de las titulares.
      let view = before.map((p) => (ids.includes(p.id) ? { ...(done.rows?.find((r) => r.id === p.id) || p) } : p));
      for (const p of rows) {
        dismissWait(p);
        try {
          const item = view.find((r) => r.id === p.id) || p;
          if (await unwindPromoPayment(item, view)) {
            const pending = paymentParts(item).pending;
            await app.store.setPayment(p.id, pending > 0
              ? { paid: true, split: true, freePlay: false, cash: 0, transfer: 0, pendingTransfer: pending, fromCredit: 0, pendingTo: item.pendingTo || null }
              : { paid: false, split: true }, app.who);
          }
          view = view.map((r) => {
            const live = app.players.find((x) => x.id === r.id) || r;
            if (r.id === p.id) return { ...live, waiting: true };
            return { ...live, waiting: r.waiting };
          });
          await retargetPromoAfterExit(p);
        } catch (e) { console.warn('promo espera', e?.code || 'sin-codigo'); }
      }
    }
    if (kind === 'accept' && host && match) {
      sgPopup = null;
      const withHost = rows.some((p) => p.id === host.id);
      const guests = rows.filter((p) => p.id !== host.id).sort((a, b) => (Number(a.guestSlot) || 0) - (Number(b.guestSlot) || 0));
      const text = groupConfirmWhatsAppText(givenName(host, app.roster), { date: match.date, time: match.time, place: placeOf(match) }, guests, withHost);
      const url = waSendUrl({ phone: withAgendaPhone(host).phone || '', text });
      if (popup) popup.location = url;
      else window.open(url, '_blank', 'noopener');
    }
    toast(msg);
    if (kind === 'wait') render();
  } finally {
    sgPopup?.close();
    sgPopup = null;
    sgAnswering = false;
  }
}
