// v296 (CDA-42): lo que debe el jugador, guardado en su fila al confirmarlo, y cómo se lo
// muestra el Autoservicio. El Autoservicio no lee los precios de Ajustes: usa dueAmount de la
// fila (o el precio guardado en el partido, en las filas de antes). Puro.
import { awaitingItems, formatARS, isFreePlay, paymentParts, roundARS } from './payments.js';
import { playerPromoKey, priceOfMatch, promoForPlayer, sameDayTitulars } from './prices.js';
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
  const date = (matches || []).find((item) => item.id === player.matchId)?.date || player.matchDate;
  const seed = remaining.find((row) => {
    if (playerPromoKey(row, remaining, roster) !== key) return false;
    const day = (matches || []).find((item) => item.id === row.matchId)?.date || row.matchDate;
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
 * Renglones del Autoservicio debajo de «Confirmado (por …)». Texto de color, sin cajas.
 * [{ cls: 'due'|'promo'|'process'|'paid'|'partial', text }]
 */
export function selfPayLines(player, match) {
  if (!confirmedTitular(player) || isFreePlay(player)) return [];
  const stored = Number(player.dueAmount);
  const due = Number.isFinite(stored) && stored >= 0 ? roundARS(stored) : roundARS(priceOfMatch(match, null));
  const promo = String(player.duePromo || '').trim();
  const promoLine = promo ? [{ cls: 'promo', text: promo }] : [];
  // Recibido: efectivo + transferencia + saldo. «Transfiere después» todavía se debe.
  const received = paymentParts(player).received;
  if (due > 0 ? received >= due : player.paid === true) return [{ cls: 'paid', text: 'Pagado' }, ...promoLine];
  if (awaitingItems(player).length) return [{ cls: 'process', text: 'Pago en proceso...' }, ...promoLine];
  if (received > 0) {
    return [
      { cls: 'partial', text: `Pagó ${formatARS(received)}` },
      { cls: 'due', text: `Faltan pagar ${formatARS(roundARS(due - received))}` },
      ...promoLine,
    ];
  }
  return [{ cls: 'due', text: `Pendiente de pago ${formatARS(due)}` }, ...promoLine];
}
