const assert = require('node:assert/strict');
const test = require('node:test');
const moeda = require('../app/shared-components/static-files/faf-moeda.js');

test('formata milhares e preserva os centavos digitados', () => {
  assert.equal(moeda.editar('1234567,89'), '1.234.567,89');
  assert.equal(moeda.editar('125704'), '125.704');
  assert.equal(moeda.editar('0,5'), '0,5');
  assert.equal(moeda.editar('1,'), '1,');
});

test('finaliza valores com duas casas sem inventar valor vazio', () => {
  assert.equal(moeda.finalizar(''), '');
  assert.equal(moeda.finalizar('125704'), '125.704,00');
  assert.equal(moeda.finalizar('1234,5'), '1.234,50');
  assert.equal(moeda.finalizar('0'), '0,00');
});

test('mantém sinal negativo visível para rejeição e limita centavos', () => {
  assert.equal(moeda.editar('-a1234,567'), '-1.234,56');
  assert.equal(moeda.editar('123,4,5'), '123,45');
});

test('calcula o total com arredondamento decimal sem erro de ponto flutuante', () => {
  assert.equal(moeda.total('0.29', '1,50'), '0,44');
  assert.equal(moeda.total('2', '1.234,56'), '2.469,12');
  assert.equal(moeda.total('1,05', '1,10'), '1,16');
  assert.equal(moeda.total('', '1,00'), '');
  assert.equal(moeda.total('1', '-1,00'), '');
});
