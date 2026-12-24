// Trasforma le risposte del gestionale in un testo breve per Nora.
// Mai nomi o ID dei maestri; il numero di maestri liberi non viene passato.
const reqs = $('Prepara richiesta').all().map(i => i.json);
const first = reqs[0] || {};
const out = (t) => [{ json: { risposta: t } }];
if (first.azione === 'errore') return out('ERRORE: ' + first.errore);

const res = $input.all().map(i => i.json);
const ZONE = 'Europe/Rome';
const link = (id) => 'https://booking.example.com/shop/product/' + id + '';
const giornoIt = (d) => DateTime.fromISO(String(d).slice(0, 10), { zone: ZONE }).setLocale('it').toFormat('ccc d LLL yyyy');
const failed = (r) => !r || r.errors || r.error || r.status === 'error';
const NOTA = 'Dati in tempo reale dal gestionale (aggiornati a ' + $now.setZone(ZONE).toFormat('dd/MM/yyyy HH:mm') + ').';

if (first.azione === 'corsi_collettivi') {
  const today = $now.setZone(ZONE).toISODate();
  const righe = [];
  const visti = new Set();
  res.forEach((r, i) => {
    if (reqs[i].id === 'lista') return;
    const p = r && r.data && r.data.products && r.data.products[0];
    if (!p) return;
    visti.add(p.id);
    const cfa = Array.isArray(p.custom_fields) ? p.custom_fields : Object.values(p.custom_fields || {});
    const cf = Object.fromEntries(cfa.map(c => [c.name, c.value]));
    const descr = String(cf['Descrizione online'] || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
    let prezzo = '';
    try { prezzo = JSON.parse(p.codice).min_price; } catch (e) {}
    const turni = [];
    (p.months || []).forEach(m => (m.events || []).forEach(e => {
      if (String(e.start_date).slice(0, 10) < today) return;
      const d = (e.dispos || [])[0] || {};
      let fine = d.end_date ? DateTime.fromISO(d.end_date, { zone: ZONE }) : null;
      if (fine && fine.hour === 0 && fine.minute === 0) fine = fine.minus({ days: 1 });
      const durata = String(d.title || '').replace(/\s*@.*$/, '');
      turni.push(giornoIt(e.start_date) + (fine && fine.toISODate() !== String(e.start_date).slice(0, 10) ? ' – ' + giornoIt(fine.toISODate()) : '') + (durata && !/^1 giorn/.test(durata) ? ' (' + durata + ')' : '') + (e.price && e.price != prezzo ? ', ' + e.price + ' €' : ''));
    }));
    righe.push('- ' + p.name + ' | prezzo da ' + prezzo + ' € a persona | età ' + (cf['Età minima'] ?? '?') + '–' + (cf['Età massima'] ?? '?') + ' anni | ' + (cf['Totale ore'] ?? '?') + ' ore totali | orario ' + (cf['Fascia oraria'] || 'vedi descrizione') + ' | ritrovo: ' + (cf['Punto di ritrovo'] || 'n.d.') + '\n  Descrizione: ' + descr + '\n  Date di inizio prenotabili online: ' + (turni.length ? turni.join('; ') : 'NESSUNA (non prenotabile online)') + '\n  Link: ' + link(p.id));
  });
  const lista = res[reqs.findIndex(r => r.id === 'lista')];
  const richiesti = new Set(reqs.map(r => r.id));
  const altri = ((lista && lista.data && (lista.data.all_products || lista.data.products)) || []).filter(p => !visti.has(p.id));
  altri.filter(p => richiesti.has(p.id)).forEach(p => righe.push('- ' + p.name + ': nessuna data futura prenotabile online.'));
  const nuovi = altri.filter(p => !richiesti.has(p.id));
  if (!righe.length) return out('ERRORE: dati del gestionale non disponibili.');
  return out(NOTA + '\nCorsi collettivi (sci, bambini) nel negozio online:\n' + righe.join('\n') + (nuovi.length ? '\nATTENZIONE (per lo staff): nel negozio ci sono corsi che Nora non legge ancora: ' + nuovi.map(p => p.name).join(', ') : ''));
}

const r = res[0];
if (failed(r)) return out('ERRORE: dati del gestionale non disponibili (' + JSON.stringify(r && (r.errors || r.error) || r).slice(0, 150) + ').');

if (first.azione === 'orari_privata') {
  const giorni = Object.values(r.giorni || {});
  if (!giorni.length) return out('Nessun dato sugli orari per questo periodo.');
  const righe = giorni.map(g => {
    const liberi = (g.intervalli || []).filter(s => s.dispo > 0).map(s => String(s.start_date).slice(11, 16) + '–' + String(s.end_date).slice(11, 16) + (s.dispo <= 2 ? ' (ultimi posti)' : ''));
    return '- ' + giornoIt(g.giorno) + ': ' + (liberi.length ? liberi.join(', ') : 'nessun orario libero online');
  });
  return out(NOTA + '\nOrari liberi online per lezione privata di ' + first.disciplina.replace('_', ' ') + (first.lingua ? ' in ' + first.lingua : '') + ' (lezioni da 1 ora, si possono prenotare più ore di fila):\n' + righe.join('\n') + '\nSono un\'indicazione, NON una prenotazione: i posti possono esaurirsi.\nLink: ' + link(first.id));
}

if (first.azione === 'prezzo_privata') {
  const d = r.data || {};
  if (!(d.total > 0)) return out('ERRORE: prezzo non calcolabile per questi dati (forse orario non prenotabile online).');
  return out(NOTA + '\nPrezzo online lezione privata di ' + first.disciplina.replace('_', ' ') + ': ' + giornoIt(first.data) + ', dalle ' + String(first.ora).padStart(2, '0') + ':00 per ' + first.ore + (first.ore > 1 ? ' ore' : ' ora') + ', ' + first.allievi + (first.allievi > 1 ? ' allievi' : ' allievo') + ' = ' + d.total + ' € totali' + (d.full_total && d.full_total !== d.total ? ' (prezzo pieno ' + d.full_total + ' €)' : '') + '.\nLink: ' + link(first.id));
}

return out('ERRORE: risposta non riconosciuta.');
