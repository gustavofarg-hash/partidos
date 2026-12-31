// v296 (CDA-42): lo que debe el jugador, guardado en su fila al confirmarlo, y cómo se lo
// muestra el Autoservicio. El Autoservicio no lee los precios de Ajustes: usa dueAmount de la
// fila (o el precio guardado en el partido, en las filas de antes). Puro.
import { awaitingItems, formatARS, isFreePlay, paymentParts, roundARS } from './payments.js';
import { matchById, playerPromoKey, priceOfMatch, promoForPlayer, sameDayTitulars } from './prices.js';
import { isSelfPending, occupiesSpot } from './self-signup.js';

/** «Promo 2x9000»: cantidad de partidos por el total de la promo. */
export function promoTag(promo) {
  if (!promo) return '';
  return `Promo ${promo.count}x${roundARS(promo.total)}`;
}

/** { dueAmount, duePromo } de una fila, con la promo del día si corresponde. */
export function dueRecord({ player, players, matches, roster, prices }) {
  const match = (matches || []).find((item) => item.id === player?.matchId) || null;
  if (!player || isFreePlay(player)) return { dueAmount: 0, duePromo: '' };
  const promo = promoForPlayer({ player, players, matches, roster, prices });
  if (promo?.special) return { dueAmount: roundARS(promo.share), duePromo: promo.ownSpecial ? 'Promo especial' : '' };
  if (promo) return { dueAmount: roundARS(promo.share), duePromo: promoTag(promo) };
  return { dueAmount: roundARS(priceOfMatch(match, prices)), duePromo: '' };
}

/** Fila confirmada y titular: la que muestra el estado de pago. */
export function confirmedTitular(player) {
  return !!player && occupiesSpot(player) && !isSelfPending(player);
}

/**
 * Qué filas cambian su monto: la persona en todos sus partidos del día (la promo reparte).
 * Devuelve [{ id, patch }] solo para las que cambian.
 */
export function duePatches({ player, players, matches, roster, prices, excludeIds = [] } = {}) {
  if (!player) return [];
  const skip = new Set((excludeIds || []).map(String));
  const remaining = (players || []).filter((row) => row && !skip.has(String(row.id)));
  // Si el jugador ya no es titular (baja o espera), se parte de un compañero del mismo día.
  const key = playerPromoKey(player, players, roster);
  const date = matchById(matches, player.matchId)?.date || player.matchDate;
  const seed = remaining.find((row) => {
    if (playerPromoKey(row, remaining, roster) !== key) return false;
    const day = matchById(matches, row.matchId)?.date || row.matchDate;
    return day === date && confirmedTitular(row);
  }) || remaining.find((row) => row.id === player.id);
  if (!seed) return [];
  const rows = sameDayTitulars({ player: seed, players: remaining, matches, roster });
  const list = rows.length ? rows.map((row) => row.player) : (confirmedTitular(seed) ? [seed] : []);
  const out = [];
  for (const row of list) {
    if (!row?.id || !confirmedTitular(row)) continue;
    const next = dueRecord({ player: row, players: remaining, matches, roster, prices });
    if (row.dueAmount === next.dueAmount && String(row.duePromo || '') === next.duePromo) continue;
    out.push({ id: row.id, patch: next });
  }
  return out;
}

/**
 * v298: qué estados de pago ve el jugador en el Autoservicio (settings/selfpay, lo cambia el admin).
 * paid: «Pagado» · process: «Pago en proceso...» · partial: «Pagó $X» + «Faltan pagar $Y» ·
 * pending: «Pendiente de pago $X» · promo: el renglón de la promo (duePromo).
 * Sin documento: solo «Pagado». El código de los otros renglones queda igual (en espera).
 */
export const SELF_PAY_KEYS = ['paid', 'process', 'partial', 'pending', 'promo'];
export const SELF_PAY_DEFAULTS = Object.freeze({ paid: true, process: false, partial: false, pending: false, promo: false });
export const SELF_PAY_LABELS = Object.freeze({
  paid: 'Pagado',
  process: 'Pago en proceso',
  partial: 'Pagó / Faltan pagar',
  pending: 'Pendiente de pago',
  promo: 'Promo (renglón de la promo)',
});
const SELF_PAY_ALL = Object.freeze({ paid: true, process: true, partial: true, pending: true, promo: true });

/** Lo guardado (o nada) → { paid, process, partial, pending, promo } con los valores por defecto. */
export function selfPayShowFrom(raw) {
  const out = { ...SELF_PAY_DEFAULTS };
  if (!raw || typeof raw !== 'object') return out;
  for (const key of SELF_PAY_KEYS) if (typeof raw[key] === 'boolean') out[key] = raw[key];
  return out;
}

/** Lo que se guarda en settings/selfpay: solo las cinco llaves, booleanas. */
export function selfPayShowRecord(input) {
  const out = {};
  for (const key of SELF_PAY_KEYS) out[key] = input?.[key] === true;
  return out;
}

/**
 * Renglones del Autoservicio debajo de «Confirmado (por …)». Texto de color, sin cajas.
 * [{ cls: 'due'|'promo'|'process'|'paid'|'partial', key, text }]
 * v298: show (selfPayShowFrom) esconde los estados apagados en Ajustes › Autoservicio. Sin show, todos.
 */
export function selfPayLines(player, match, show = SELF_PAY_ALL) {
  if (!confirmedTitular(player) || isFreePlay(player)) return [];
  const on = { ...SELF_PAY_ALL, ...(show && typeof show === 'object' ? show : {}) };
  const stored = Number(player.dueAmount);
  const due = Number.isFinite(stored) && stored >= 0 ? roundARS(stored) : roundARS(priceOfMatch(match, null));
  const promo = String(player.duePromo || '').trim();
  const isSpecial = promo.startsWith('Promo especial');
  const promoLine = promo && on.promo === true ? [{ cls: isSpecial ? 'promo special-self' : 'promo', key: 'promo', text: promo }] : [];
  const state = (key, lines) => (on[key] === true ? lines : []);
  // Recibido: efectivo + transferencia + saldo. «Transfiere después» todavía se debe.
  const received = paymentParts(player).received;
  if (due > 0 ? received >= due : player.paid === true) return [...state('paid', [{ cls: 'paid', key: 'paid', text: 'Pagado' }]), ...promoLine];
  if (awaitingItems(player).length) return [...state('process', [{ cls: 'process', key: 'process', text: 'Pago en proceso...' }]), ...promoLine];
  if (received > 0) {
    return [
      ...state('partial', [
        { cls: 'partial', key: 'partial', text: `Pagó ${formatARS(received)}` },
        { cls: 'due', key: 'partial', text: `Faltan pagar ${formatARS(roundARS(due - received))}` },
      ]),
      ...promoLine,
    ];
  }
  return [...state('pending', [{ cls: 'due', key: 'pending', text: `Pendiente de pago ${formatARS(due)}` }]), ...promoLine];
}
