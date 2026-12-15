// Posição dos produtos na lista e no PDF (campo `ordem`) a partir do código.
//
// O campo `ordem` só é comparado entre produtos da mesma categoria, mas é
// numerado de forma global. Por isso o encaixe mexe no mínimo de produtos: usa
// a vaga deixada por um cinto excluído e, sem vaga, empurra só os vizinhos até
// a próxima. Cada produto alterado é uma mudança a mais para sincronizar (e um
// possível conflito com a outra máquina).

const { numeroDoCodigo } = require('./ids');

const ordemDe = (p) => p.ordem ?? 0;

// Encaixa `produto` (que já deve estar em `produtos`, com o código novo) na
// posição do número dele dentro da categoria: logo depois do maior número
// abaixo do seu. Sem nenhum número acima (ou código sem número), vai para o fim.
// Altera o campo `ordem` dos produtos recebidos.
function encaixarPorCodigo(produtos, produto, prefixo) {
  const outros = produtos
    .filter((p) => p !== produto)
    .sort((a, b) => ordemDe(a) - ordemDe(b));
  const numero = numeroDoCodigo(produto.codigo, prefixo || '');

  let anterior = null; // maior número abaixo do produto
  let seguinte = null; // menor número acima do produto
  if (numero !== null) {
    for (const p of outros) {
      if (p.categoriaId !== produto.categoriaId) continue;
      const n = numeroDoCodigo(p.codigo, prefixo || '');
      if (n === null) continue;
      if (n <= numero) {
        if (!anterior || n >= anterior.n) anterior = { p, n };
      } else if (!seguinte || n < seguinte.n) {
        seguinte = { p, n };
      }
    }
  }

  let pos = outros.length;
  if (seguinte) pos = anterior ? outros.indexOf(anterior.p) + 1 : outros.indexOf(seguinte.p);

  produto.ordem = pos > 0 ? ordemDe(outros[pos - 1]) + 1 : 0;
  let ultima = produto.ordem;
  for (let i = pos; i < outros.length && ordemDe(outros[i]) <= ultima; i += 1) {
    ultima += 1;
    outros[i].ordem = ultima;
  }
}

module.exports = { encaixarPorCodigo };
