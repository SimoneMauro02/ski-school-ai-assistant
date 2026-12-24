// Prepara le richieste HTTP verso le API pubbliche (senza login) del gestionale.
// Solo LETTURA: catalogo, orari liberi, calcolo prezzo. Nessuna prenotazione.
const inp = $input.first().json;
const BASE = 'https://booking.example.com/api/v1/';
const ZONE = 'Europe/Rome';
const PROD = { sci: 101, snowboard: 102, freestyle_sci: 103, freestyle_snowboard: 104 };
// Corsi collettivi nel negozio online. Se la scuola ne aggiunge, "Riassumi" lo segnala.
const GROUPS = [201, 202, 203, 204, 205, 206, 207, 208, 209];
const LANG = { it: 'italiano', en: 'inglese', english: 'inglese', fr: 'francese', es: 'spagnolo', ru: 'russo', de: 'tedesco', deutsch: 'tedesco', french: 'francese', spanish: 'spagnolo', russian: 'russo', german: 'tedesco', italian: 'italiano' };

const enc = (pairs) => pairs.map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(String(v))).join('&');
const err = (msg) => [{ json: { azione: 'errore', errore: msg } }];

const azione = String(inp.azione || '').trim();
const disc = String(inp.disciplina || 'sci').toLowerCase().trim().replace(/[\s-]+/g, '_');
const pid = PROD[disc];
const form = 'application/x-www-form-urlencoded; charset=UTF-8';

if (azione === 'corsi_collettivi') {
  const items = GROUPS.map(id => ({ json: { azione, id, method: 'GET', url: BASE + 'products?id=' + id + '&dispo=true', body: '' } }));
  items.push({ json: { azione, id: 'lista', method: 'GET', url: BASE + 'products?status=active', body: '' } });
  return items;
}

if (!pid) return err('disciplina non valida: usa sci, snowboard, freestyle_sci o freestyle_snowboard');
const giorno = DateTime.fromISO(String(inp.data_inizio || inp.data || '').slice(0, 10), { zone: ZONE });
if (!giorno.isValid) return err('data non valida: usa il formato AAAA-MM-GG');
if (giorno < $now.setZone(ZONE).startOf('day')) return err('la data è già passata');

if (azione === 'orari_privata') {
  const n = Math.min(Math.max(parseInt(inp.giorni, 10) || 1, 1), 7);
  const raw = String(inp.lingua || '').toLowerCase().trim();
  const lingua = LANG[raw] || (Object.values(LANG).includes(raw) ? raw : '');
  const body = enc([['lang', lingua], ['gen', ''], ['inizio', giorno.toISODate()], ['fine', giorno.plus({ days: n }).toISODate()], ['location', 'Valle Esempio'], ['product_id', pid], ['ore_piene', 'true'], ['access_token', '']]);
  return [{ json: { azione, id: pid, disciplina: disc, lingua, method: 'POST', url: BASE + 'private-availability', contentType: form, body } }];
}

if (azione === 'prezzo_privata') {
  const ora = parseInt(String(inp.ora_inizio ?? '').slice(0, 2), 10);
  const ore = Math.min(Math.max(parseInt(inp.ore, 10) || 1, 1), 8);
  const allievi = Math.min(Math.max(parseInt(inp.allievi, 10) || 1, 1), 10);
  if (!(ora >= 8 && ora + ore <= 22)) return err('ora di inizio non valida: usa un numero intero, es. 10');
  const fmt = (h) => giorno.set({ hour: h, minute: 0 }).toFormat("yyyy-MM-dd'T'HH:mmZZ");
  const P = 'products[0]';
  const body = enc([[P + '[id]', pid], [P + '[status]', 1], [P + '[location]', 'Valle Esempio'], [P + '[partecipanti]', allievi], [P + '[persone]', allievi], [P + '[events][0][start_date]', fmt(ora)], [P + '[events][0][end_date]', fmt(ora + ore)], [P + '[events][0][persone]', allievi], [P + '[events][0][partecipanti]', allievi], [P + '[events][0][fisso]', 'false']]);
  return [{ json: { azione, id: pid, disciplina: disc, data: giorno.toISODate(), ora, ore, allievi, method: 'POST', url: BASE + 'private-price', contentType: form, body } }];
}

return err('azione non valida: usa corsi_collettivi, orari_privata o prezzo_privata');
