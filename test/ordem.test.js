const test = require('node:test');
const assert = require('node:assert/strict');
const { encaixarPorCodigo } = require('../lib/ordem');

const p = (codigo, ordem, categoriaId = 'c001') => ({ id: codigo, codigo, ordem, categoriaId });
const codigos = (lista, categoriaId = 'c001') => lista
  .filter((x) => x.categoriaId === categoriaId)
  .sort((a, b) => a.ordem - b.ordem)
  .map((x) => x.codigo);

function trocar(lista, de, para) {
  const alvo = lista.find((x) => x.codigo === de);
  alvo.codigo = para;
  encaixarPorCodigo(lista, alvo, 'CM-');
  return alvo;
}

test('número de um cinto excluído: ocupa a vaga sem mexer nos outros', () => {
  const lista = [p('CM-024', 56), p('CM-026', 58), p('CM-108', 164), p('CM-109', 165), p('CM-110', 166)];
  assert.equal(trocar(lista, 'CM-109', 'CM-025').ordem, 57);
  assert.deepEqual(codigos(lista), ['CM-024', 'CM-025', 'CM-026', 'CM-108', 'CM-110']);
  assert.deepEqual(lista.map((x) => x.ordem), [56, 58, 164, 57, 166]);
});

test('sem vaga: empurra só os vizinhos até a próxima vaga', () => {
  const lista = [p('CM-001', 0), p('CM-003', 1), p('CF-101', 2, 'c002'), p('CM-004', 4), p('CM-009', 5)];
  trocar(lista, 'CM-009', 'CM-002');
  assert.deepEqual(codigos(lista), ['CM-001', 'CM-002', 'CM-003', 'CM-004']);
  assert.deepEqual(lista.map((x) => x.ordem), [0, 2, 3, 4, 1]);
});

test('menor número vai para o começo e o maior para o fim da categoria', () => {
  const lista = [p('CF-101', 0, 'c002'), p('CM-002', 1), p('CM-003', 2), p('CM-004', 3), p('CF-102', 4, 'c002')];
  trocar(lista, 'CM-004', 'CM-001');
  assert.deepEqual(codigos(lista), ['CM-001', 'CM-002', 'CM-003']);
  trocar(lista, 'CM-001', 'CM-010');
  assert.deepEqual(codigos(lista), ['CM-002', 'CM-003', 'CM-010']);
  assert.deepEqual(codigos(lista, 'c002'), ['CF-101', 'CF-102']);
});

test('cinto novo com o próximo número fica no fim mesmo com vagas de excluídos', () => {
  const lista = [p('CM-001', 0), p('CM-004', 8), p('CM-005', 9)];
  const novo = p('CM-006', 0);
  lista.push(novo);
  encaixarPorCodigo(lista, novo, 'CM-');
  assert.deepEqual(codigos(lista), ['CM-001', 'CM-004', 'CM-005', 'CM-006']);
});

test('código sem número vai para o fim', () => {
  const lista = [p('CM-001', 0), p('CM-002', 1), p('CM-003', 2)];
  trocar(lista, 'CM-001', 'ESPECIAL');
  assert.deepEqual(codigos(lista), ['CM-002', 'CM-003', 'ESPECIAL']);
});
