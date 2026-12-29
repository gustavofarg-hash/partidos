// Qué aviso mandar cuando un jugador se anota solo. Lo usa la Cloud Function.
// No importa Firebase: las pruebas lo pueden cargar directo.

function classifySelfSignup(before, after) {
  if (!before && after?.selfSignup === true && after?.tentative === true && after?.waiting !== true) return 'alta';
  if (!before && after?.selfSignup === true && after?.waiting === true) return 'espera';
  return '';
}

function dayLabel(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!match) return '';
  return `${Number(match[3])}/${match[2]}`;
}

const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

function weekdayName(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!match) return '';
  const utc = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  const name = DAYS[utc.getUTCDay()] || '';
  return name ? name.charAt(0).toUpperCase() + name.slice(1) : '';
}

/** v297: lo que la respuesta de «Aceptar» le devuelve al celular del organizador (jugador, día, hora y lugar). */
function acceptedInfo(playerName, match) {
  return {
    name: String(playerName || '').trim().slice(0, 60),
    date: String(match?.date || ''),
    time: String(match?.time || ''),
    venueName: String(match?.venueName || 'Polideportivo Colegiales').trim().slice(0, 80),
  };
}

const PRODUCTION_PROJECT = 'futbol-partidos';
const TRIAL_PROJECT = 'mis-partidos-prueba';
const PRODUCTION_BASE = 'https://gustavofarg-hash.github.io/partidos/';
const TRIAL_BASE = 'https://gustavofarg-hash.github.io/partidos/prueba/';

function appBase(project) {
  return String(project || '') === TRIAL_PROJECT ? TRIAL_BASE : PRODUCTION_BASE;
}

/**
 * v298: link del Autoservicio del jugador, como playerLink de js/share.js:
 * {base}autoservicio/#/jugador/{rosterId}/{token del organizador|-}/{clave del link}.
 * Sin clave (ficha nunca reseteada): .../{rosterId}/{token}; sin token tampoco: .../{rosterId}.
 */
const SELF_SERVICE_PATH = 'autoservicio/';
function selfServiceUrl(project, rosterId, token = '', key = '') {
  const id = String(rosterId || '').trim();
  const base = `${appBase(project)}${SELF_SERVICE_PATH}`;
  if (!id) return base;
  const tok = String(token || '').trim();
  const k = String(key || '').trim();
  const head = `${base}#/jugador/${encodeURIComponent(id)}`;
  if (k) return `${head}/${tok ? encodeURIComponent(tok) : '-'}/${encodeURIComponent(k)}`;
  return tok ? `${head}/${encodeURIComponent(tok)}` : head;
}

/** v298: { id, token, key } de un hash #/jugador/... (como playerLinkParts de js/share.js). */
function selfLinkParts(hash) {
  const parts = String(hash || '').replace(/^.*?#/, '#').replace(/^#\/?/, '').split('/');
  if (parts[0] !== 'jugador' || !parts[1]) return null;
  const dec = (v) => { try { return decodeURIComponent(v); } catch { return v; } };
  return { id: dec(parts[1]), token: parts[2] && parts[2] !== '-' ? dec(parts[2]) : '', key: parts[3] ? dec(parts[3]) : '' };
}

/**
 * v298: token y clave del link del «Te confirmaron». Manda la fila del jugador (shareToken del organizador
 * con el que se anotó) y la clave vigente de rosterLocks (si la ficha se reseteó, la de la fila puede ser vieja).
 * Si la fila no trae token, se usa el link que el jugador guardó al activar los avisos (playerTokens.links),
 * solo si es de esta ficha y con la clave vigente.
 */
function confirmLinkParts({ rosterId, player, lockKey, links }) {
  const id = String(rosterId || '').trim();
  const lock = String(lockKey || '').trim();
  let token = String(player?.shareToken || '').trim();
  let key = lock || String(player?.linkKey || '').trim();
  if (!token) {
    for (const hash of links || []) {
      const parts = selfLinkParts(hash);
      if (!parts || parts.id !== id || !parts.token) continue;
      if (lock && parts.key !== lock) continue;
      token = parts.token;
      if (!key) key = parts.key;
      break;
    }
  }
  return { token, key };
}

function decideUrlFor(project) {
  const id = String(project || '') === TRIAL_PROJECT ? TRIAL_PROJECT : PRODUCTION_PROJECT;
  return `https://southamerica-east1-${id}.cloudfunctions.net/decideSignup`;
}

// v239: igual que courtLabel de js/venues.js (acá es CommonJS y no se puede importar).
function courtLabel(match) {
  const raw = String(match?.court || '').trim().replace(/\s+/g, ' ');
  if (!raw) return '';
  const rest = raw.replace(/^cancha\b/i, '').trim();
  if (/^cancha\b/i.test(raw)) return rest ? `Cancha ${rest}` : 'Cancha';
  return `Cancha ${raw}`;
}

function pushCopy(kind, player, match, project) {
  const name = String(player?.name || '').trim() || 'Un jugador';
  const venue = String(match?.venueName || 'Polideportivo Colegiales').trim() || 'Polideportivo Colegiales';
  // v239: la cancha va en el aviso, como en el WhatsApp de «se hizo un lugar».
  const court = courtLabel(match);
  const place = court ? `${venue} (${court})` : venue;
  const base = appBase(project);
  if (kind === 'confirmado') {
    const day = [weekdayName(match?.date), dayLabel(match?.date)].filter(Boolean).join(' ');
    const when = [day, match?.time || ''].filter(Boolean).join(' ');
    return {
      title: 'Mis Partidos',
      body: `¡Te confirmaron para el ${when} en ${place}!`,
      // v298: el link completo del Autoservicio (antes iba #/jugador/{id} en la app del organizador).
      url: selfServiceUrl(project, player?.rosterId, player?.shareToken, player?.linkKey),
    };
  }
  const when = [dayLabel(match?.date), match?.time || '', place].filter(Boolean).join(' · ');
  const verb = kind === 'alta'
    ? 'se anotó y espera confirmación'
    : kind === 'espera'
      ? 'entró en la lista de espera'
      : 'se bajó';
  const id = encodeURIComponent(String(match?.id || ''));
  const hash = kind === 'alta' ? '#/a-confirmar' : `#/partido/${id}`;
  return {
    title: 'Mis Partidos',
    body: `${player?.lead || `${name} ${verb}`}. ${when}`,
    url: `${base}${hash}`,
  };
}

function organizerUids(match, holders, onlyUid) {
  const only = String(onlyUid || '').trim();
  if (only) return [only];
  const ids = [];
  const created = String(match?.createdByUid || '').trim();
  if (created) ids.push(created);
  for (const id of match?.adders || []) {
    const uid = String(id || '').trim();
    if (uid && uid !== '*') ids.push(uid);
  }
  if (!ids.length) {
    for (const id of holders || []) {
      const uid = String(id || '').trim();
      if (uid) ids.push(uid);
    }
  }
  return [...new Set(ids)];
}

/**
 * v260: los celulares de cada organizador, agrupados por uid, en el orden de uids.
 * Cada organizador recibe su propio token de Aceptar/Rechazar: así se sabe quién
 * tocó. Un organizador sin celulares registrados no recibe nada (ni token).
 */
function recipientGroups(uids, rows) {
  const byUid = new Map();
  for (const uid of uids || []) {
    const id = String(uid || '').trim();
    if (id && !byUid.has(id)) byUid.set(id, []);
  }
  for (const row of rows || []) {
    const id = String(row?.uid || '').trim();
    if (!byUid.has(id) || !row?.token) continue;
    byUid.get(id).push(row);
  }
  return [...byUid.entries()].filter(([, list]) => list.length).map(([uid, list]) => ({ uid, rows: list }));
}

/** v260: nombre del organizador para acceptedBy y el Registro (como acceptedByPatch de la app). */
function organizerLabel(name) {
  return String(name || '').trim().replace(/\s+/g, ' ').slice(0, 40);
}

/**
 * v260: qué se escribe al decidir desde el aviso. Con el uid del organizador que
 * recibió el aviso (y su nombre), Aceptar guarda acceptedBy y el Registro lo nombra.
 * Un token viejo sin uid (de antes de v260) sigue como antes: «Desde el aviso».
 */
function decisionWrites(action, decision, organizerName, now) {
  const uid = String(action?.uid || '').trim();
  const name = uid ? organizerLabel(organizerName) : '';
  const playerPatch = decision === 'aceptar'
    ? { tentative: null, tentativeAt: null, updatedAt: now, ...(name ? { acceptedBy: name } : {}) }
    : null;
  return {
    playerPatch,
    actorUid: uid && name ? uid : 'aviso',
    actorName: name || 'Desde el aviso',
  };
}

const DECIDE_URL = decideUrlFor(PRODUCTION_PROJECT);
const ACTION_TTL_MS = 12 * 60 * 60 * 1000;

/** Datos del push. El alta lleva el token para Aceptar o Rechazar sin abrir la app. */
function pushFields(kind, copy, extra = {}) {
  const data = {
    title: copy.title,
    body: copy.body,
    url: copy.url,
    icon: 'icons/icon-192.png',
    badge: 'icons/badge-mono.png',
    kind: String(kind || ''),
    tag: String(extra.tag || ''),
  };
  if (kind === 'alta' && extra.actionToken && extra.playerId) {
    data.actionToken = String(extra.actionToken);
    data.playerId = String(extra.playerId);
    data.decideUrl = decideUrlFor(extra.project);
  }
  return data;
}

/** Botones del aviso. Vacío si no es un alta o si no hay token: el toque abre la pestaña. */
function noticeActions(data) {
  if (data?.kind !== 'alta' || !data.actionToken || !data.decideUrl) return [];
  return [
    { action: 'aceptar', title: 'Aceptar' },
    { action: 'rechazar', title: 'Rechazar' },
  ];
}

/**
 * Si el token de un solo uso puede aceptar o rechazar ese pendiente.
 * spotsLeft es cuántos lugares quedan en la lista.
 */
/** v297: la fila ya está confirmada (titular, no pendiente). */
function alreadyConfirmed(doc, player) {
  return !!player && String(player.id || '') === String(doc?.playerId || '')
    && player.tentative !== true && player.waiting !== true && player.noPlay !== true;
}

function actionDecision(doc, player, decision, now, spotsLeft) {
  if (!doc) return { ok: false, status: 404, error: 'no existe' };
  // v297: Aceptar sobre alguien que ya estaba confirmado (desde la app o con otro aviso): se dice eso, no el error.
  if (decision === 'aceptar' && alreadyConfirmed(doc, player)) {
    return { ok: false, status: 409, error: 'ya confirmado', alreadyConfirmed: true, name: String(player.name || '').trim().slice(0, 60) };
  }
  if (doc.used === true) return { ok: false, status: 410, error: 'ya se usó' };
  if (!(Number(doc.expiresAt) > Number(now))) return { ok: false, status: 410, error: 'venció' };
  if (decision !== 'aceptar' && decision !== 'rechazar') return { ok: false, status: 400, error: 'decisión' };
  if (!player || player.tentative !== true || String(player.id || '') !== String(doc.playerId || '')) {
    return { ok: false, status: 409, error: 'ya no está pendiente' };
  }
  if (decision === 'rechazar') return { ok: true, op: 'delete' };
  return { ok: true, op: 'confirm' };
}


/* ---------- v339: avisos de anotaciones con invitados ---------- */
const cleanName = (value) => String(value ?? '').trim().replace(/\s+/g, ' ');

/** Igual que namesJoiner de js/guests.js. */
function namesJoiner(next) {
  const word = String(next ?? '').trim().toLocaleLowerCase('es').normalize('NFC').replace(/^[^\p{L}]+/u, '');
  const m = /^h?([iíï])(.*)$/u.exec(word);
  if (!m) return 'y';
  if (m[1] === 'í') return 'e';
  const after = m[2].normalize('NFD').replace(/[\u0300-\u036f]/g, '').charAt(0);
  return after && 'aeou'.includes(after) ? 'y' : 'e';
}

/** Igual que joinNames de js/guests.js. */
function joinNames(names) {
  const list = (names || []).map(cleanName).filter(Boolean);
  if (list.length <= 1) return list.join('');
  const last = list[list.length - 1];
  return list.slice(0, -1).join(', ') + ' ' + namesJoiner(last) + ' ' + last;
}

/** Igual que groupNoticeText de js/self-guests.js. */
function groupNoticeText({ hostName, guests, kind }) {
  const names = (guests || []).map((g) => cleanName(g?.name ?? g));
  const n = names.length;
  const plural = n === 1 ? '1 invitado' : n + ' invitados';
  if (kind === 'later') return n === 1 ? hostName + ' quiere sumar a ' + names[0] : hostName + ' quiere sumar a ' + n + ' invitados: ' + joinNames(names);
  if (kind === 'waiting') return hostName + ' se anotó en la lista de espera con ' + plural + ': ' + joinNames(names);
  return hostName + ' se quiere anotar con ' + plural + ': ' + joinNames(names);
}

const isPendingRow = (p) => !!p && p.tentative === true && p.waiting !== true;
const rowsOf = (snap) => (snap?.docs || []).map((d) => ({ id: d.id, ...(d.data() || {}) }));

/** Invitados del Autoservicio de ese anfitrión, en el orden de la tarjeta de la app. */
function selfGuestsOf(rows, hostId) {
  return (rows || []).filter((p) => p && p.selfGuest === true && String(p.invitedBy || '') === hostId)
    .sort((a, b) => (Number(a.guestSlot) || 0) - (Number(b.guestSlot) || 0));
}

/** Texto de la baja con invitados, o '' si es una baja común. */
function dropPushText(ping, notices, rows) {
  const playerId = String(ping?.playerId || '');
  const name = cleanName(ping?.name);
  const gid = String(ping?.matchId || '') + '__' + String(ping?.rosterId || '');
  const at = Number(ping?.createdAt) || 0;
  const near = (notices || []).filter((n) => n && n.matchId === ping.matchId && n.rosterId === ping.rosterId
    && at - (Number(n.createdAt) || 0) >= 0 && at - (Number(n.createdAt) || 0) <= 60000)
    .sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
  if (ping?.rosterId && playerId.startsWith(gid + '__g') && /^__g\d+$/.test(playerId.slice(gid.length))) {
    const notice = near.find((n) => n.kind === 'guest' && cleanName(n.guests?.[0]) === name);
    const host = (rows || []).find((p) => p.rosterId === ping.rosterId && !p.invitedBy);
    const hostName = cleanName(notice?.name || host?.name);
    return hostName && name ? name + ' (invitado de ' + hostName + ') se bajó' : '';
  }
  const notice = near[0];
  if (notice?.kind !== 'host' || (rows || []).some((p) => p.id === playerId)) return '';
  const guests = (notice.guests || []).map(cleanName).filter(Boolean);
  if (!guests.length) return '';
  return (name || cleanName(notice.name)) + ' se bajó con ' + (guests.length === 1 ? 'su invitado' : 'sus invitados') + ' ' + joinNames(guests);
}

/**
 * Arma el aviso al organizador. buttons: si lleva Aceptar/Rechazar.
 * Con invitados, o si no se pudieron leer las filas, va sin botones.
 */
async function signupPush(db, ping, match, project) {
  const kind = ping?.kind;
  const copy = pushCopy(kind, { name: ping?.name }, match, project);
  const playerId = String(ping?.playerId || '');
  const solo = { copy, buttons: kind === 'alta' && !!playerId };
  if (!playerId) return solo;
  const withText = (lead) => pushCopy(kind, { name: ping?.name, lead }, match, project);
  if (kind === 'baja') {
    if (!ping.rosterId) return solo;
    try {
      const [nSnap, pSnap] = await Promise.all([
        db.collection('dropNotices').where('matchId', '==', ping.matchId).get(),
        db.collection('players').where('matchId', '==', ping.matchId).get(),
      ]);
      const text = dropPushText(ping, rowsOf(nSnap), rowsOf(pSnap));
      return text ? { copy: withText(text), buttons: false } : solo;
    } catch { return solo; }
  }
  if (kind !== 'alta' && kind !== 'espera') return solo;
  let rows;
  try {
    rows = rowsOf(await db.collection('players').where('matchId', '==', ping.matchId).get());
  } catch {
    return { copy, buttons: false };
  }
  const host = rows.find((p) => p.id === playerId) || null;
  const hostName = String(ping.name || '').trim() || 'Un jugador';
  const guests = selfGuestsOf(rows, playerId);
  if (kind === 'espera') {
    const waiting = guests.filter((g) => g.waiting === true);
    return waiting.length ? { copy: withText(groupNoticeText({ hostName, guests: waiting, kind: 'waiting' })), buttons: false } : solo;
  }
  const pending = guests.filter(isPendingRow);
  if (pending.length) {
    const text = groupNoticeText({ hostName, guests: pending, kind: isPendingRow(host) ? 'group' : 'later' });
    return { copy: withText(text), buttons: false };
  }
  // Otros invitados del anfitrión: Rechazar desde el aviso los dejaría sueltos.
  if (rows.some((p) => String(p.invitedBy || '') === playerId)) return { copy, buttons: false };
  return solo;
}

const GROUP_REFUSAL = 'Tiene invitados. Abrí la app para responder por todo el grupo.';

/** v337: contadores del partido al rechazar una fila. Solo resta cupo si la fila lo ocupaba. */
function rejectCountPatch(match, player) {
  if (!player) return null;
  if (player.waiting === true) {
    const waits = Number(match?.waitCount);
    return Number.isInteger(waits) && waits > 0 ? { waitCount: waits - 1 } : null;
  }
  if (player.noPlay === true) return null;
  const count = Number(match?.playerCount);
  return Number.isInteger(count) && count > 0 ? { playerCount: count - 1 } : null;
}

/** v337: cuerpo de la transacción de decideSignup. Si ya se decidió, no escribe nada. */
async function decideInTransaction(db, tx, actionRef, decision, spotsLeft) {
  const actionSnap = await tx.get(actionRef);
  const action = actionSnap.exists ? actionSnap.data() : null;
  const playerRef = action?.playerId ? db.doc(`players/${action.playerId}`) : null;
  const playerSnap = playerRef ? await tx.get(playerRef) : null;
  const player = playerSnap?.exists ? { id: action.playerId, ...playerSnap.data() } : null;
  const result = actionDecision(action, player, decision, Date.now(), spotsLeft);
  if (!result.ok) return result;
  // v339: con invitados no se decide desde el aviso. Nada se escribe.
  if (player.matchId) {
    const mates = rowsOf(await tx.get(db.collection('players').where('matchId', '==', player.matchId)));
    const guests = mates.filter((p) => String(p.invitedBy || '') === player.id);
    const blocks = result.op === 'delete' ? guests.length > 0 : guests.some(isPendingRow);
    if (blocks) return { ok: false, status: 409, error: GROUP_REFUSAL, group: true };
  }
  // v260: el organizador que recibió este aviso (el token es suyo).
  const orgUid = String(action?.uid || '').trim();
  const orgSnap = orgUid ? await tx.get(db.doc(`users/${orgUid}`)) : null;
  const writes = decisionWrites(action, decision, orgSnap?.exists ? orgSnap.data()?.name : '', Date.now());
  // v337: el contador del partido cambia en la misma transacción que la baja.
  const matchRef = result.op === 'delete' && player.matchId ? db.doc(`matches/${player.matchId}`) : null;
  const matchSnap = matchRef ? await tx.get(matchRef) : null;
  tx.update(actionRef, { used: true, usedAt: Date.now(), decision });
  if (result.op === 'delete') {
    tx.delete(playerRef);
    const count = matchSnap?.exists ? rejectCountPatch(matchSnap.data() || {}, player) : null;
    if (count) tx.update(matchRef, { ...count, updatedAt: Date.now() });
  }
  else tx.update(playerRef, writes.playerPatch);
  return {
    ...result,
    actorUid: writes.actorUid,
    actorName: writes.actorName,
    matchId: player.matchId,
    confirmToken: player.confirmToken || '',
    playerName: player.name || '',
    rosterId: player.rosterId || '',
  };
}

// ───────── v296 (CDA-43): «Nuevo partido» para los jugadores que activaron las notificaciones ─────────

/** Partido que el jugador puede ver y que todavía no empezó. */
function matchOpenForPlayers(match, now = Date.now()) {
  if (!match || match.cancelled === true || match.playerVisible === false) return false;
  const start = Number(match.startsAt);
  if (Number.isFinite(start) && start > 0) return start > now;
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(match.date || ''));
  if (!day) return false;
  const today = new Date(now - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return String(match.date) >= today;
}

/** Organizadores que participan en el partido: quien lo creó y quienes pueden anotar. '*' = todos. */
function matchParticipants(match) {
  const out = new Set();
  const created = String(match?.createdByUid || '').trim();
  if (created) out.add(created);
  for (const id of match?.adders || []) {
    const uid = String(id || '').trim();
    if (uid) out.add(uid);
  }
  return out;
}

function sortMatches(list) {
  return [...list].sort((a, b) => String(a.date || '').localeCompare(String(b.date || ''))
    || String(a.time || '').localeCompare(String(b.time || ''))
    || String(a.id || '').localeCompare(String(b.id || '')));
}

/**
 * «Nuevo partido: sábado 12/12 20:00. Anotate en Autoservicio» o, si son varios,
 * «Nuevos partidos: 3 el sábado 12/12» (varios días: «… y 1 el domingo 13/12»).
 */
function newMatchesBody(matches) {
  const list = sortMatches(matches || []);
  if (!list.length) return '';
  const day = (iso) => [weekdayName(iso).toLowerCase(), dayLabel(iso)].filter(Boolean).join(' ');
  if (list.length === 1) {
    const when = [day(list[0].date), String(list[0].time || '')].filter(Boolean).join(' ');
    return `Nuevo partido: ${when}. Anotate en Autoservicio`;
  }
  const byDay = new Map();
  for (const match of list) byDay.set(match.date, (byDay.get(match.date) || 0) + 1);
  const bits = [...byDay.entries()].map(([iso, n]) => `${n} el ${day(iso)}`);
  return `Nuevos partidos: ${bits.length > 1 ? `${bits.slice(0, -1).join(', ')} y ${bits[bits.length - 1]}` : bits[0]}`;
}

const LINK_PATH = /^#\/jugador\/[A-Za-z0-9_-]{1,80}(\/[A-Za-z0-9_-]{1,120}){0,2}$/;

/**
 * Un aviso por celular (token): junta los partidos nuevos de todos los organizadores a los que
 * se suscribió (un partido compartido cuenta una vez). Sin notificaciones activadas, nada.
 * tokenDocs: [{ rosterId, token, enabled, orgs: [uid], links: { uid: '#/jugador/…' } }]
 * Devuelve [{ token, refs: [índices de tokenDocs], matches, url }].
 */
function newMatchTargets(matches, tokenDocs, now = Date.now()) {
  const open = (matches || []).filter((match) => matchOpenForPlayers(match, now));
  if (!open.length) return [];
  const byToken = new Map();
  (tokenDocs || []).forEach((row, index) => {
    const token = String(row?.token || '');
    if (!token || row?.enabled !== true) return;
    const orgs = (Array.isArray(row.orgs) ? row.orgs : []).map((uid) => String(uid || '').trim()).filter(Boolean);
    if (!orgs.length) return;
    const hits = open.filter((match) => {
      const who = matchParticipants(match);
      return who.has('*') || orgs.some((uid) => who.has(uid));
    });
    if (!hits.length) return;
    let entry = byToken.get(token);
    if (!entry) { entry = { token, refs: [], matches: new Map(), links: [], rosterId: String(row.rosterId || '') }; byToken.set(token, entry); }
    entry.refs.push(index);
    for (const match of hits) entry.matches.set(match.id, match);
    for (const uid of orgs) {
      const path = String(row.links?.[uid] || '');
      if (LINK_PATH.test(path)) entry.links.push({ uid, path });
    }
  });
  return [...byToken.values()].map((entry) => {
    const list = sortMatches([...entry.matches.values()]);
    const first = matchParticipants(list[0]);
    const link = entry.links.find((item) => first.has(item.uid) || first.has('*')) || entry.links[0];
    const path = link ? link.path : `#/jugador/${encodeURIComponent(entry.rosterId)}`;
    return { token: entry.token, refs: entry.refs, matches: list, path };
  });
}

/** Texto y destino del aviso de partidos nuevos. */
function newMatchesCopy(matches, path, project) {
  return { title: 'Mis Partidos', body: newMatchesBody(matches), url: `${appBase(project)}${path || ''}` };
}

/**
 * v298: pagos nuevos a confirmar que anotó un organizador para OTRO (quien cobró ≠ quien anotó).
 * Solo efectivo o transferencia, con byUid (los pendientes viejos no dicen quién los cargó).
 * before/after: el documento del jugador antes y después.
 */
function newPaymentsToConfirm(before, after) {
  const list = (doc) => (Array.isArray(doc?.awaiting) ? doc.awaiting : []);
  const seen = new Set(list(before).map((item) => String(item?.id || '')).filter(Boolean));
  const out = [];
  for (const item of list(after)) {
    const id = String(item?.id || '').trim();
    const toUid = String(item?.toUid || '').trim();
    const byUid = String(item?.byUid || '').trim();
    const amount = Number(item?.amount);
    if (!id || seen.has(id)) continue;
    if (item?.kind !== 'cash' && item?.kind !== 'transfer') continue;
    if (!(amount > 0) || !toUid || !byUid || toUid === byUid) continue;
    out.push({ id, kind: item.kind, amount: Math.round(amount), toUid, byUid });
  }
  return out;
}

/** v298: $5.000 (miles con punto, sin decimales), como formatARS de la app. */
function moneyLabel(amount) {
  const n = Math.round(Number(amount) || 0);
  const digits = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${n < 0 ? '-' : ''}$${digits}`;
}

/** v298: «Martes 8/12 18:30». */
function matchWhenLabel(match) {
  const day = [weekdayName(match?.date), dayLabel(match?.date)].filter(Boolean).join(' ');
  const time = /^\d{1,2}:\d{2}$/.test(String(match?.time || '').trim()) ? String(match.time).trim() : '';
  return [day, time].filter(Boolean).join(' ');
}

/**
 * v298: el aviso al organizador que cobró. Título «Confirmá lo que anotó {quien anotó}:» y
 * cuerpo «{jugador} te pagó $5.000 en Efectivo el partido del Martes 8/12 18:30?».
 */
function paymentConfirmCopy({ recorderName, playerName, item, match, project }) {
  const by = String(recorderName || '').trim() || 'otro organizador';
  const who = String(playerName || '').trim() || 'Un jugador';
  const how = item?.kind === 'transfer' ? 'Transferencia' : 'Efectivo';
  const when = matchWhenLabel(match);
  return {
    title: `Confirmá lo que anotó ${by}:`,
    body: `${who} te pagó ${moneyLabel(item?.amount)} en ${how}${when ? ` el partido del ${when}` : ''}?`,
    url: `${appBase(project)}#/`,
  };
}

/** v298: los datos del push de pago (botones Confirmar/Rechazar en el worker). */
function paymentPushFields(copy, { playerId, itemId, tag }) {
  return {
    title: copy.title,
    body: copy.body,
    url: copy.url,
    icon: 'icons/icon-192.png',
    badge: 'icons/badge-mono.png',
    kind: 'pago',
    tag: String(tag || ''),
    playerId: String(playerId || ''),
    itemId: String(itemId || ''),
  };
}

module.exports = {
  rejectCountPatch, decideInTransaction,
  namesJoiner, joinNames, groupNoticeText, signupPush, dropPushText, GROUP_REFUSAL,
  classifySelfSignup, pushCopy, organizerUids, dayLabel, acceptedInfo,
  pushFields, noticeActions, actionDecision, DECIDE_URL, ACTION_TTL_MS,
  recipientGroups, organizerLabel, decisionWrites,
  appBase, decideUrlFor, PRODUCTION_PROJECT, TRIAL_PROJECT,
  selfServiceUrl, selfLinkParts, confirmLinkParts,
  newPaymentsToConfirm, moneyLabel, matchWhenLabel, paymentConfirmCopy, paymentPushFields,
  matchOpenForPlayers, matchParticipants, newMatchesBody, newMatchTargets, newMatchesCopy,
};
