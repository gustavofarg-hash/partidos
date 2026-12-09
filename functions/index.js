// Avisos al crear signupPings/{id}. Manda el push y borra el aviso.
// Si no hay tokens, igual lo borra. En futbol-partidos los links van a la
// app publicada. En mis-partidos-prueba, a /prueba/. Región southamerica-east1.
const { onDocumentCreated, onDocumentWritten } = require('firebase-functions/v2/firestore');
const { onRequest } = require('firebase-functions/v2/https');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { getMessaging } = require('firebase-admin/messaging');
const crypto = require('crypto');
const { pushCopy, organizerUids, pushFields, actionDecision, ACTION_TTL_MS, recipientGroups, decisionWrites, newMatchTargets, newMatchesCopy, acceptedInfo, confirmLinkParts, newPaymentsToConfirm, paymentConfirmCopy, paymentPushFields } = require('./logic');

initializeApp();

function cloudProject() {
  return String(process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT || process.env.GCP_PROJECT || '');
}

exports.notifySelfSignup = onDocumentCreated(
  { document: 'signupPings/{pingId}', region: 'southamerica-east1' },
  async (event) => {
    const ping = event.data?.data() || null;
    const db = getFirestore();
    const ref = event.data?.ref;
    if (!ping || !ping.kind || !ping.matchId) {
      if (ref) await ref.delete().catch(() => {});
      return;
    }
    if (ping.kind === 'confirmado') {
      const rosterId = String(ping.rosterId || '');
      const tokens = [];
      const links = [];
      if (rosterId) {
        const found = await db.collection('playerTokens').where('rosterId', '==', rosterId).get();
        found.forEach((doc) => {
          const token = String(doc.data()?.token || '');
          // v296: «Activar notificaciones» destildado apaga también este aviso.
          if (token && doc.data()?.enabled !== false) tokens.push({ token, ref: doc.ref });
          const saved = doc.data()?.links;
          if (saved && typeof saved === 'object') links.push(...Object.values(saved).map(String));
        });
      }
      // v298: el link completo del Autoservicio: token del organizador (fila) y clave vigente (rosterLocks).
      let linkPlayer = null;
      let lockKey = '';
      if (tokens.length && rosterId) {
        const playerId = String(ping.playerId || '');
        const [playerSnap, lockSnap] = await Promise.all([
          playerId ? db.doc(`players/${playerId}`).get() : Promise.resolve(null),
          db.doc(`rosterLocks/${rosterId}`).get(),
        ]);
        linkPlayer = playerSnap?.exists ? playerSnap.data() : null;
        lockKey = lockSnap?.exists ? String(lockSnap.data()?.key || '') : '';
      }
      const linkParts = confirmLinkParts({ rosterId, player: linkPlayer, lockKey, links });
      const matchSnap = await db.doc(`matches/${ping.matchId}`).get();
      const match = matchSnap.exists ? { id: ping.matchId, ...matchSnap.data() } : {
        id: ping.matchId,
        date: ping.date || '',
        time: ping.time || '',
        venueName: ping.venueName || '',
      };
      const copy = pushCopy('confirmado', { name: ping.name, rosterId, shareToken: linkParts.token, linkKey: linkParts.key }, match, cloudProject());
      if (tokens.length) {
        const res = await getMessaging().sendEachForMulticast({
          tokens: tokens.map((row) => row.token),
          data: pushFields('confirmado', copy, { tag: `confirm-${event.params.pingId}` }),
        });
        const dead = [];
        res.responses.forEach((row, index) => {
          const code = row.error?.code || '';
          if (code === 'messaging/registration-token-not-registered' || code === 'messaging/invalid-registration-token') {
            dead.push(tokens[index].ref.delete().catch(() => {}));
          }
        });
        await Promise.all(dead);
      }
      if (ref) await ref.delete().catch(() => {});
      return;
    }
    const matchSnap = await db.doc(`matches/${ping.matchId}`).get();
    const match = matchSnap.exists ? { id: ping.matchId, ...matchSnap.data() } : {
      id: ping.matchId,
      date: ping.date || '',
      time: ping.time || '',
      venueName: ping.venueName || '',
    };
    let holders = [];
    if (ping.rosterId) {
      const roster = await db.doc(`roster/${ping.rosterId}`).get();
      holders = roster.exists ? roster.data()?.holders || [] : [];
    }
    const uids = organizerUids(match, holders, ping.organizerUid);
    const tokens = [];
    for (let i = 0; i < uids.length; i += 10) {
      const slice = uids.slice(i, i + 10);
      if (!slice.length) continue;
      const found = await db.collection('organizerTokens').where('uid', 'in', slice).get();
      found.forEach((doc) => {
        const token = String(doc.data()?.token || '');
        if (token) tokens.push({ token, uid: String(doc.data()?.uid || ''), ref: doc.ref });
      });
    }
    const project = cloudProject();
    const copy = pushCopy(ping.kind, { name: ping.name }, match, project);
    const playerId = String(ping.playerId || '');
    // v260: un token de Aceptar/Rechazar por organizador, con su uid, para saber quién tocó.
    for (const group of recipientGroups(uids, tokens)) {
      let actionToken = '';
      if (ping.kind === 'alta' && playerId) {
        actionToken = crypto.randomBytes(32).toString('hex');
        await db.doc(`signupActions/${actionToken}`).set({
          playerId,
          matchId: ping.matchId,
          uid: group.uid,
          used: false,
          createdAt: Date.now(),
          expiresAt: Date.now() + ACTION_TTL_MS,
        });
      }
      const res = await getMessaging().sendEachForMulticast({
        tokens: group.rows.map((row) => row.token),
        data: pushFields(ping.kind, copy, { actionToken, playerId, tag: `signup-${event.params.pingId}`, project }),
      });
      const dead = [];
      res.responses.forEach((row, index) => {
        const code = row.error?.code || '';
        if (code === 'messaging/registration-token-not-registered' || code === 'messaging/invalid-registration-token') {
          dead.push(group.rows[index].ref.delete().catch(() => {}));
        }
      });
      await Promise.all(dead);
    }
    if (ref) await ref.delete().catch(() => {});
  },
);

exports.decideSignup = onRequest({ region: 'southamerica-east1', cors: true, invoker: 'public' }, async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'POST' });
    return;
  }
  const token = String(req.body?.token || '');
  const decision = String(req.body?.decision || '');
  if (!/^[a-f0-9]{64}$/.test(token)) {
    res.status(400).json({ ok: false, error: 'token' });
    return;
  }
  const db = getFirestore();
  const actionRef = db.doc(`signupActions/${token}`);
  try {
    const preview = await actionRef.get();
    const previewAction = preview.exists ? preview.data() : null;
    let spotsLeft = 1;
    if (decision === 'aceptar' && previewAction?.playerId) {
      const peek = await db.doc(`players/${previewAction.playerId}`).get();
      const matchId = peek.data()?.matchId;
      if (matchId) {
        const mates = await db.collection('players').where('matchId', '==', matchId).get();
        const matchSnap = await db.doc(`matches/${matchId}`).get();
        const cap = Number(matchSnap.data()?.capacity) > 0 ? Number(matchSnap.data().capacity) : 14;
        const taken = mates.docs.filter((doc) => {
          const row = doc.data() || {};
          return row.waiting !== true && row.noPlay !== true && row.selfPending !== true;
        }).length;
        spotsLeft = cap - taken;
      }
    }
    const outcome = await db.runTransaction(async (tx) => {
      const actionSnap = await tx.get(actionRef);
      const action = actionSnap.exists ? actionSnap.data() : null;
      const playerRef = action?.playerId ? db.doc(`players/${action.playerId}`) : null;
      const playerSnap = playerRef ? await tx.get(playerRef) : null;
      const player = playerSnap?.exists ? { id: action.playerId, ...playerSnap.data() } : null;
      const result = actionDecision(action, player, decision, Date.now(), spotsLeft);
      if (!result.ok) return result;
      // v260: el organizador que recibió este aviso (el token es suyo).
      const orgUid = String(action?.uid || '').trim();
      const orgSnap = orgUid ? await tx.get(db.doc(`users/${orgUid}`)) : null;
      const writes = decisionWrites(action, decision, orgSnap?.exists ? orgSnap.data()?.name : '', Date.now());
      tx.update(actionRef, { used: true, usedAt: Date.now(), decision });
      if (result.op === 'delete') tx.delete(playerRef);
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
    });
    if (!outcome.ok) {
      res.status(outcome.status || 409).json(outcome.alreadyConfirmed
        ? { ok: false, error: outcome.error, alreadyConfirmed: true, name: outcome.name || '' }
        : { ok: false, error: outcome.error });
      return;
    }
    if (outcome.op === 'delete') {
      if (outcome.confirmToken) await db.doc(`confirmations/${outcome.confirmToken}`).delete().catch(() => {});
      if (outcome.matchId) {
        await db.doc(`matches/${outcome.matchId}`).update({
          playerCount: FieldValue.increment(-1),
          updatedAt: Date.now(),
        }).catch(() => {});
      }
    }
    let accepted = null;
    if (outcome.matchId) {
      const matchSnap = await db.doc(`matches/${outcome.matchId}`).get();
      const match = matchSnap.exists ? matchSnap.data() : {};
      // v297: el aviso local «Confirmado correctamente …» del celular del organizador.
      if (decision === 'aceptar') accepted = acceptedInfo(outcome.playerName, match);
      const when = [match.date || '', match.time || ''].filter(Boolean).join(' · ');
      await db.collection('log').add({
        at: Date.now(),
        actorUid: outcome.actorUid || 'aviso',
        actorName: outcome.actorName || 'Desde el aviso',
        section: 'partidos',
        type: decision === 'aceptar' ? 'aceptó' : 'rechazó',
        matchId: outcome.matchId,
        matchDate: String(match.date || ''),
        matchTime: String(match.time || ''),
        matchLabel: String(when || 'Partido').slice(0, 160),
        editors: ['*'],
        playerName: String(outcome.playerName || '').slice(0, 80),
        hostName: '',
        detail: decision === 'aceptar' ? 'Aceptó la anotación' : 'Rechazó la anotación',
        amount: 0,
        method: '',
        rosterId: String(outcome.rosterId || ''),
      }).catch(() => {});
      if (outcome.op === 'confirm' && outcome.rosterId) {
        await db.collection('signupPings').add({
          kind: 'confirmado',
          name: String(outcome.playerName || '').slice(0, 60),
          playerId: String(outcome.playerId || previewAction?.playerId || ''),
          rosterId: String(outcome.rosterId || ''),
          matchId: String(outcome.matchId || ''),
          date: String(match.date || ''),
          time: String(match.time || ''),
          venueName: String(match.venueName || 'Polideportivo Colegiales').slice(0, 80),
          createdAt: Date.now(),
          organizerUid: '',
          shareToken: '',
        }).catch(() => {});
      }
    }
    res.status(200).json(accepted ? { ok: true, op: outcome.op, ...accepted } : { ok: true, op: outcome.op });
  } catch (error) {
    res.status(500).json({ ok: false, error: 'no se pudo' });
  }
});

// v296 (CDA-43): partido nuevo visible (o uno oculto que se hizo visible). Un aviso por celular,
// con todos los partidos del ping juntos, a los jugadores que activaron las notificaciones en
// el Autoservicio de un organizador que participa en el partido.
exports.notifyNewMatches = onDocumentCreated(
  { document: 'matchPings/{pingId}', region: 'southamerica-east1' },
  async (event) => {
    const ping = event.data?.data() || null;
    const ref = event.data?.ref;
    const db = getFirestore();
    const ids = Array.isArray(ping?.matchIds) ? [...new Set(ping.matchIds.map(String))].slice(0, 20) : [];
    if (!ids.length) {
      if (ref) await ref.delete().catch(() => {});
      return;
    }
    const snaps = await Promise.all(ids.map((id) => db.doc(`matches/${id}`).get()));
    const matches = snaps.filter((snap) => snap.exists).map((snap) => ({ id: snap.id, ...snap.data() }));
    const found = await db.collection('playerTokens').where('enabled', '==', true).get();
    const docs = [];
    found.forEach((doc) => docs.push({ ref: doc.ref, data: doc.data() || {} }));
    const project = cloudProject();
    const targets = newMatchTargets(matches, docs.map((row) => row.data), Date.now());
    for (const target of targets) {
      const copy = newMatchesCopy(target.matches, target.path, project);
      const res = await getMessaging().sendEachForMulticast({
        tokens: [target.token],
        data: pushFields('nuevo-partido', copy, { tag: `matches-${event.params.pingId}` }),
      });
      const code = res.responses[0]?.error?.code || '';
      if (code === 'messaging/registration-token-not-registered' || code === 'messaging/invalid-registration-token') {
        await Promise.all(target.refs.map((index) => docs[index].ref.delete().catch(() => {})));
      }
    }
    if (ref) await ref.delete().catch(() => {});
  },
);

// v298: un organizador anotó que el jugador le pagó a OTRO organizador (efectivo o transferencia):
// queda en players/{id}.awaiting y el que cobró lo confirma. Aviso solo a ese organizador (organizerTokens,
// como los demás avisos de organizador), con Confirmar/Rechazar. Los botones abren la app y hacen lo mismo
// que ✅/❌ de «Tenés N pagos para confirmar». No escribe nada en el jugador.
exports.notifyPaymentConfirm = onDocumentWritten(
  { document: 'players/{playerId}', region: 'southamerica-east1' },
  async (event) => {
    const before = event.data?.before?.exists ? event.data.before.data() : null;
    const after = event.data?.after?.exists ? event.data.after.data() : null;
    if (!after) return;
    const items = newPaymentsToConfirm(before, after);
    if (!items.length) return;
    const db = getFirestore();
    const project = cloudProject();
    const matchId = String(after.matchId || '');
    const matchSnap = matchId ? await db.doc(`matches/${matchId}`).get() : null;
    const match = matchSnap?.exists ? { id: matchId, ...matchSnap.data() } : { id: matchId, date: String(after.matchDate || ''), time: String(after.matchTime || '') };
    const names = new Map();
    const nameOf = async (uid) => {
      if (names.has(uid)) return names.get(uid);
      const snap = await db.doc(`users/${uid}`).get().catch(() => null);
      const name = snap?.exists ? String(snap.data()?.name || '').trim() : '';
      names.set(uid, name);
      return name;
    };
    for (const item of items) {
      const found = await db.collection('organizerTokens').where('uid', '==', item.toUid).get();
      const tokens = [];
      found.forEach((doc) => {
        const token = String(doc.data()?.token || '');
        if (token) tokens.push({ token, ref: doc.ref });
      });
      if (!tokens.length) continue;
      const copy = paymentConfirmCopy({
        recorderName: await nameOf(item.byUid),
        playerName: after.name,
        item,
        match,
        project,
      });
      const res = await getMessaging().sendEachForMulticast({
        tokens: tokens.map((row) => row.token),
        data: paymentPushFields(copy, { playerId: event.params.playerId, itemId: item.id, tag: `pago-${event.params.playerId}-${item.id}` }),
      });
      const dead = [];
      res.responses.forEach((row, index) => {
        const code = row.error?.code || '';
        if (code === 'messaging/registration-token-not-registered' || code === 'messaging/invalid-registration-token') {
          dead.push(tokens[index].ref.delete().catch(() => {}));
        }
      });
      await Promise.all(dead);
    }
  },
);
