// Tests de monday.mjs: números, equivalencia de etiquetas y cantidad de renglones.
// Correr: node --test monday.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { buildColumnValues, matchLabel, resolveQuantity } from './monday.mjs'

const num = (raw) => buildColumnValues({ f: 'c' }, { f: raw }, { c: 'numbers' }).c

test('números: residuo de coma flotante y separadores', () => {
  // caso Plastigas 00032-00002601: el QR de ARCA trae el residuo
  assert.equal(num('1361841.1800000002'), '1361841.18')
  assert.equal(num('1361841,1800000002'), '1361841.18')
  assert.equal(num('0.30000000000000004'), '0.3')
  assert.equal(num('1.234,56'), '1234.56')
  assert.equal(num('1,234.56'), '1234.56')
  assert.equal(num('1.234.567'), '1234567')
  assert.equal(num('354.172'), '354172') // Chile: miles
})

test('números: precios con 3-4 decimales (Potenza, Bonavetti, Galmes) ya no se inflan', () => {
  assert.equal(num('98750.000'), '98750')
  assert.equal(num('142148.8000'), '142148.8')
  assert.equal(num('7850.1500'), '7850.15')
  assert.equal(num('26467.8200'), '26467.82')
})

test('etiquetas: tique = ticket (caso Galmes 00025-00002133)', () => {
  const labels = ['Factura A', 'Factura C', 'Nota de Credito A', 'Nota de Débito', 'Comprobante', 'Ticket Factura A']
  assert.equal(matchLabel('Tique Factura A', labels), 'Ticket Factura A')
  assert.equal(matchLabel('TIQUE FACTURA A', labels), 'Ticket Factura A')
  assert.equal(matchLabel('Ticket Factura A', labels), 'Ticket Factura A')
})

test('etiquetas: tildes y mayúsculas', () => {
  const labels = ['Nota de Credito A', 'Nota de Débito']
  assert.equal(matchLabel('Nota de Crédito A', labels), 'Nota de Credito A')
  assert.equal(matchLabel('Nota de Debito', labels), 'Nota de Débito')
})

test('etiquetas: sin equivalente claro queda como lo leyó la IA', () => {
  const labels = ['Factura A', 'Factura C']
  assert.equal(matchLabel('Factura B', labels), 'Factura B')
  assert.equal(matchLabel('Tique Factura A', labels), 'Tique Factura A') // el tablero no tiene "Ticket": se crea como siempre
  assert.equal(matchLabel('Factura A', []), 'Factura A')
  assert.equal(matchLabel('Factura A', undefined), 'Factura A')
  // dos etiquetas equivalentes: no se adivina cuál
  assert.equal(matchLabel('Tique Factura A', ['Ticket Factura A', 'Tique  factura a ']), 'Tique Factura A')
  // la exacta gana aunque haya otra equivalente
  assert.equal(matchLabel('Tique Factura A', ['Ticket Factura A', 'Tique Factura A']), 'Tique Factura A')
})

test('buildColumnValues usa las etiquetas del tablero (desplegable y estado)', () => {
  const types = { d: 'dropdown', s: 'status' }
  const labels = { d: ['Ticket Factura A'], s: ['Comprobante Leído'] }
  const cv = buildColumnValues({ document_type: 'd', ar_tipo_comprobante: 's' },
    { document_type: 'Tique Factura A', ar_tipo_comprobante: 'Comprobante Leido' }, types, labels)
  assert.deepEqual(cv.d, { labels: ['Ticket Factura A'] })
  assert.deepEqual(cv.s, { label: 'Comprobante Leído' })
  // sin etiquetas (como antes): pasa tal cual
  const cv2 = buildColumnValues({ document_type: 'd' }, { document_type: 'Tique Factura A' }, types)
  assert.deepEqual(cv2.d, { labels: ['Tique Factura A'] })
})

test('cantidad: "1.000" es una unidad cuando cantidad × precio cuadra con el subtotal (Galmes)', () => {
  assert.equal(resolveQuantity('1.000', '7850.15', '7850.15'), 1)
  assert.equal(resolveQuantity('1.000', '26467.82', '26467.82'), 1)
  assert.equal(resolveQuantity('1,000', '7850.15', '7850.15'), 1)
  assert.equal(resolveQuantity('12.500', '100', '1250'), 12.5)
})

test('cantidad: "5.000" son cinco mil cuando el subtotal lo confirma', () => {
  assert.equal(resolveQuantity('5.000', '37.5', '187500'), 5000)
})

test('cantidad: con bonificación sigue eligiendo bien', () => {
  // 1 unidad de 10.000 con 25% de descuento → subtotal 7.500
  assert.equal(resolveQuantity('1.000', '10000', '7500'), 1)
})

test('cantidad: sin datos para decidir queda como siempre', () => {
  assert.equal(resolveQuantity('1.000', '', '7850.15'), 1000)
  assert.equal(resolveQuantity('1.000', '7850.15', ''), 1000)
  assert.equal(resolveQuantity('1.000', '50', '99999999'), 1000) // ninguna cuadra
  assert.equal(resolveQuantity('3', '100', '300'), 3)
  assert.equal(resolveQuantity('2.5', '100', '250'), 2.5)
  assert.equal(resolveQuantity('', '100', '300'), null)
})
