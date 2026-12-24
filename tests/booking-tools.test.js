// Runs the two n8n Code nodes outside n8n, against a fake booking API.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { DateTime, Settings } = require('luxon');

Settings.now = () => Date.parse('2027-01-11T09:00:00+01:00');
const load = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const PREPARE = load('prepare_request.js');
const SUMMARISE = load('summarise_response.js');

const runNode = (code, { first = {}, all = [], previous = [] }) =>
  new Function('$input', '$', '$now', 'DateTime', code)(
    { first: () => ({ json: first }), all: () => all },
    () => ({ all: () => previous }),
    DateTime.now(),
    DateTime,
  );

function ask(input, api = () => ({})) {
  const requests = runNode(PREPARE, { first: input });
  const responses = requests.map((r) => ({ json: r.json.azione === 'errore' ? {} : api(r.json) }));
  const answer = runNode(SUMMARISE, { all: responses, previous: requests })[0].json.risposta;
  return { requests: requests.map((r) => r.json), answer };
}

const PRICE = { azione: 'prezzo_privata', disciplina: 'sci', data_inizio: '2027-01-16', ora_inizio: 10, ore: 2, allievi: 2 };

test('price: returns the total given by the booking system', () => {
  const { requests, answer } = ask(PRICE, () => ({ data: { total: 160 } }));
  assert.match(requests[0].url, /private-price$/);
  assert.match(answer, /2 ore, 2 allievi = 160 € totali/);
});

test('slots: lists free slots only and hides how many instructors are free', () => {
  const { answer } = ask(
    { azione: 'orari_privata', disciplina: 'snowboard', data_inizio: '2027-01-16', giorni: 1, lingua: 'english' },
    () => ({ giorni: { a: { giorno: '2027-01-16', intervalli: [
      { dispo: 7, start_date: '2027-01-16T10:00', end_date: '2027-01-16T11:00' },
      { dispo: 0, start_date: '2027-01-16T11:00', end_date: '2027-01-16T12:00' },
    ] } } }),
  );
  assert.match(answer, /10:00–11:00/);
  assert.doesNotMatch(answer, /11:00–12:00/);
  assert.doesNotMatch(answer, /\b7\b/);
});

test('courses: skips past dates and flags courses the tool does not know', () => {
  const { answer } = ask({ azione: 'corsi_collettivi' }, (r) => {
    if (r.id === 'lista') return { data: { products: [{ id: 201, name: 'Weekend' }, { id: 999, name: 'Nuovo corso' }] } };
    if (r.id !== 201) return { data: { products: [] } };
    return { data: { products: [{ id: 201, name: 'Weekend', codice: '{"min_price":90}', custom_fields: [],
      months: [{ events: [{ start_date: '2027-01-02', price: 90 }, { start_date: '2027-01-16', price: 90 }] }] }] } };
  });
  assert.match(answer, /16 gen 2027/);
  assert.doesNotMatch(answer, /2 gen 2027/);
  assert.match(answer, /Nuovo corso/);
});

test('invalid input never reaches the API', () => {
  const never = () => assert.fail('the API should not be called');
  assert.match(ask({ ...PRICE, disciplina: 'curling' }, never).answer, /^ERRORE/);
  assert.match(ask({ ...PRICE, data_inizio: '2027-01-01' }, never).answer, /data è già passata/);
  assert.match(ask({ ...PRICE, ora_inizio: 23 }, never).answer, /ora di inizio/);
});

test('API failure becomes a message the agent can handle', () => {
  assert.match(ask(PRICE, () => ({ error: 'boom' })).answer, /^ERRORE: dati del gestionale non disponibili/);
});
