// Build the conversation history for the brain.
// Current message = Messaggio pronto. History = everything else from the last 7 days (max 20), oldest first.
// Old messages are shortened: text max 300 chars, image descriptions max 150 chars.
const msg = $('Messaggio pronto').first().json;
const labels = { cliente: 'Cliente', nora: 'Nora (risposta inviata)', staff_app: 'Staff (dal telefono)' };
const IMG = '(Immagine inviata dal cliente, descrizione automatica)';
const short = (t, n) => (t.length > n ? t.slice(0, n).trimEnd() + '…' : t);

const compact = (text) => {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim();
  const i = t.indexOf(IMG);
  if (i >= 0) {
    const caption = t.slice(0, i).trim();
    const desc = t.slice(i + IMG.length).trim();
    return (caption ? short(caption, 300) + ' ' : '') + IMG + ' ' + short(desc, 150);
  }
  return short(t, 300);
};

const rows = $input.all()
  .map(i => i.json)
  .filter(r => r.wamid !== msg.wamid)
  .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
  .slice(-20);

const storia = rows.map(r => {
  const t = DateTime.fromISO(String(r.ts ?? r.createdAt)).setZone('Europe/Rome').toFormat('dd/MM HH:mm');
  return `[${t}] ${labels[r.direction] ?? r.direction}: ${compact(r.text)}`;
}).join('\n');

return [{ json: { ...msg, storia } }];