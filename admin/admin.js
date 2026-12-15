// Frontend do painel admin (JS puro, sem framework). Cliente da API HTTP:
// carrega produtos/categorias/intro, faz o CRUD via fetch, controla os forms,
// o filtro/busca da lista, o drag-and-drop de categorias, os uploads e o
// disparo da geração de PDF. Toda a persistência acontece no servidor.

const $ = (sel) => document.querySelector(sel);

const formProduto = $('#form-produto');
const formIntro = $('#form-intro');
const formCategoria = $('#form-categoria');
const listaCategorias = $('#lista-categorias');
const selectCategoriaProduto = $('#select-categoria-produto');
const seletorCategoriaPdf = $('#seletor-categoria-pdf');
const filtroCategoriaLista = $('#filtro-categoria-lista');
const buscaProduto = $('#busca-produto');
const btnBuscar = $('#btn-buscar');
const grupos = $('#grupos');
const contador = $('#contador');

let filtroCategoria = '';
let filtroTexto = '';
let filtroPendentes = false;
const checkPendentes = $('#filtro-pendentes');
const qtdPendentes = $('#pendentes-qtd');
const labelPendentes = checkPendentes.closest('label');
const tituloForm = $('#titulo-form');
const btnSalvar = $('#btn-salvar');
const btnLimpar = $('#btn-limpar');
const btnSalvarCategoria = $('#btn-salvar-categoria');
const btnCancelarCategoria = $('#btn-cancelar-categoria');
const btnPdf2 = $('#btn-pdf-2');
const btnPdf3 = $('#btn-pdf-3');
const arquivoFoto = $('#arquivo-foto');
const previewFoto = $('#preview-foto');
const previewCor = $('#preview-cor');
const inputCor1 = $('#cor1');
const inputCor2 = $('#cor2');
const usarCor2 = $('#usar-cor2');
const cor2Wrap = $('#cor2-wrap');
const toast = $('#toast');

let produtos = [];
let categorias = [];
let prefixoAtual = '';

function atualizarEstadoForm() {
  const temCategoria = !!selectCategoriaProduto.value;
  const temCodigo = !!formProduto.elements.codigo.value.trim();

  formProduto.elements.codigo.disabled = !temCategoria;

  const camposResto = [
    formProduto.elements.nome,
    formProduto.elements.preco,
    formProduto.elements.descricao,
    formProduto.elements.nomeCor,
    arquivoFoto,
    btnSalvar,
  ];
  for (const el of camposResto) el.disabled = !temCodigo;
}

async function carregar() {
  const [pProds, pCats, pIntro] = await Promise.all([
    fetch('/api/produtos').then((r) => r.json()),
    fetch('/api/categorias').then((r) => r.json()),
    fetch('/api/intro').then((r) => r.json()),
  ]);
  produtos = pProds;
  categorias = pCats;
  renderCategorias();
  popularSelectsCategoria();
  renderProdutos();
  preencherIntro(pIntro);
  atualizarEstadoForm();
}

function esc(s) {
  if (s == null) return '';
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatarPreco(v) {
  return Number(v || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

// CSS de fundo da amostra: sólido (só cor1) ou dividido na diagonal de
// cima-esquerda p/ baixo-direita (gradiente 45° com corte seco em 50%).
function fundoAmostra(c1, c2) {
  const base = c1 || '#3b2416';
  return c2
    ? `background:linear-gradient(45deg, ${base} 50%, ${c2} 50%)`
    : `background:${base}`;
}

/* ---------- Categorias ---------- */

function renderCategorias() {
  if (!categorias.length) {
    listaCategorias.innerHTML = '<li class="vazio-cat">Nenhuma categoria. Crie uma acima para começar.</li>';
    return;
  }
  listaCategorias.innerHTML = categorias.map((c) => `
    <li class="categoria-item" draggable="true" data-id="${c.id}">
      <span class="categoria-drag" title="Arraste para reordenar">⋮⋮</span>
      <span class="categoria-nome">${esc(c.nome)}</span>
      ${c.prefixoCodigo ? `<span class="categoria-prefixo" title="Prefixo do código">${esc(c.prefixoCodigo)}</span>` : ''}
      <span class="categoria-acoes">
        <button class="botao botao-fantasma botao-mini" data-editar-cat="${c.id}">Editar</button>
        <button class="botao botao-perigo botao-mini" data-excluir-cat="${c.id}">Excluir</button>
      </span>
    </li>
  `).join('');
  listaCategorias.querySelectorAll('[data-editar-cat]').forEach((el) => {
    el.addEventListener('click', () => editarCategoria(el.dataset.editarCat));
  });
  listaCategorias.querySelectorAll('[data-excluir-cat]').forEach((el) => {
    el.addEventListener('click', () => excluirCategoria(el.dataset.excluirCat));
  });
  ativarDragCategorias();
}

let dragCatId = null;

function ativarDragCategorias() {
  listaCategorias.querySelectorAll('.categoria-item').forEach((el) => {
    el.addEventListener('dragstart', (e) => {
      dragCatId = el.dataset.id;
      el.classList.add('arrastando');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', el.dataset.id);
    });
    el.addEventListener('dragend', () => {
      el.classList.remove('arrastando');
      listaCategorias.querySelectorAll('.alvo-drop').forEach((x) => x.classList.remove('alvo-drop'));
      dragCatId = null;
    });
    el.addEventListener('dragover', (e) => {
      e.preventDefault();
      if (!dragCatId || el.dataset.id === dragCatId) return;
      listaCategorias.querySelectorAll('.alvo-drop').forEach((x) => x.classList.remove('alvo-drop'));
      el.classList.add('alvo-drop');
    });
    el.addEventListener('drop', async (e) => {
      e.preventDefault();
      const origemId = dragCatId;
      const destinoId = el.dataset.id;
      if (!origemId || origemId === destinoId) return;
      const idsAtuais = Array.from(listaCategorias.querySelectorAll('.categoria-item')).map((x) => x.dataset.id);
      const novaOrdem = idsAtuais.filter((id) => id !== origemId);
      const idxDestino = novaOrdem.indexOf(destinoId);
      novaOrdem.splice(idxDestino, 0, origemId);
      await reordenarCategorias(novaOrdem);
    });
  });
}

async function reordenarCategorias(ordemIds) {
  const resposta = await fetch('/api/categorias/reordenar', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ordemIds }),
  });
  if (resposta.ok) carregar();
  else mostrarToast('Erro ao reordenar', 'erro');
}

function popularSelectsCategoria() {
  const opcoesProduto = categorias
    .map((c) => `<option value="${c.id}">${esc(c.nome)}</option>`)
    .join('');

  // Preserva a categoria escolhida no formulário quando a lista é recarregada
  // (ex.: depois de salvar ou de sincronizar sem recarregar a página).
  const valorProdutoAtual = selectCategoriaProduto.value;
  selectCategoriaProduto.innerHTML = categorias.length
    ? `<option value="">- selecione -</option>${opcoesProduto}`
    : '<option value="">- crie uma categoria antes -</option>';
  if (categorias.find((c) => c.id === valorProdutoAtual)) selectCategoriaProduto.value = valorProdutoAtual;

  const contagem = new Map();
  for (const p of produtos) {
    contagem.set(p.categoriaId, (contagem.get(p.categoriaId) || 0) + 1);
  }
  const opcoesPdf = categorias.map((c) => {
    const n = contagem.get(c.id) || 0;
    const sufixo = n === 0 ? ' (vazia)' : ` (${n})`;
    return `<option value="${c.id}"${n === 0 ? ' disabled' : ''}>${esc(c.nome)}${sufixo}</option>`;
  }).join('');

  const valorPdfAtual = seletorCategoriaPdf.value;
  seletorCategoriaPdf.innerHTML = categorias.length
    ? opcoesPdf
    : '<option value="">(sem categorias)</option>';
  if (categorias.find((c) => c.id === valorPdfAtual && (contagem.get(c.id) || 0) > 0)) {
    seletorCategoriaPdf.value = valorPdfAtual;
  }

  // Filtro da lista de produtos: "Todas" + cada categoria com contador
  const opcoesFiltro = categorias.map((c) => {
    const n = contagem.get(c.id) || 0;
    return `<option value="${c.id}">${esc(c.nome)} (${n})</option>`;
  }).join('');
  filtroCategoriaLista.innerHTML = `<option value="">Todas as categorias</option>${opcoesFiltro}`;
  if (filtroCategoria && categorias.find((c) => c.id === filtroCategoria)) {
    filtroCategoriaLista.value = filtroCategoria;
  } else {
    filtroCategoria = '';
    filtroCategoriaLista.value = '';
  }
}

filtroCategoriaLista.addEventListener('change', () => {
  filtroCategoria = filtroCategoriaLista.value;
  renderProdutos();
});

checkPendentes.addEventListener('change', () => {
  filtroPendentes = checkPendentes.checked;
  renderProdutos();
});

function aplicarBusca() {
  filtroTexto = buscaProduto.value;
  renderProdutos();
}

btnBuscar.addEventListener('click', aplicarBusca);
buscaProduto.addEventListener('keydown', (e) => { if (e.key === 'Enter') aplicarBusca(); });
buscaProduto.addEventListener('search', aplicarBusca); // limpa com o ×

formCategoria.addEventListener('submit', async (e) => {
  e.preventDefault();
  const nome = formCategoria.elements.nome.value.trim();
  // Input só aceita letras/números; backend adiciona "-" automaticamente.
  const prefixoCodigo = formCategoria.elements.prefixoCodigo.value.trim().replace(/[^A-Za-z0-9]/g, '');
  if (!nome) return;
  const id = formCategoria.elements.id.value;
  const url = id ? `/api/categorias/${id}` : '/api/categorias';
  const metodo = id ? 'PUT' : 'POST';
  const resposta = await fetch(url, {
    method: metodo,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nome, prefixoCodigo }),
  });
  if (resposta.ok) {
    mostrarToast(id ? 'Categoria atualizada' : 'Categoria adicionada', 'sucesso');
    limparFormCategoria();
    recarregarPagina();
  } else {
    const { erro } = await resposta.json().catch(() => ({}));
    mostrarToast(erro || 'Erro ao salvar categoria', 'erro');
  }
});

btnCancelarCategoria.addEventListener('click', limparFormCategoria);

// Bloqueia caracteres inválidos no input de prefixo em tempo real
formCategoria.elements.prefixoCodigo.addEventListener('input', (e) => {
  const limpo = e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  if (limpo !== e.target.value) e.target.value = limpo;
});

function limparFormCategoria() {
  formCategoria.reset();
  formCategoria.elements.id.value = '';
  btnSalvarCategoria.textContent = 'Adicionar';
  btnCancelarCategoria.classList.add('escondido');
}

function editarCategoria(id) {
  const c = categorias.find((x) => x.id === id);
  if (!c) return;
  formCategoria.elements.id.value = c.id;
  formCategoria.elements.nome.value = c.nome;
  // Remove o "-" final do prefixo salvo para mostrar só o que o usuário digitou
  formCategoria.elements.prefixoCodigo.value = (c.prefixoCodigo || '').replace(/-+$/, '');
  btnSalvarCategoria.textContent = 'Salvar';
  btnCancelarCategoria.classList.remove('escondido');
  formCategoria.elements.nome.focus();
}

async function excluirCategoria(id) {
  const c = categorias.find((x) => x.id === id);
  if (!c) return;
  if (!confirm(`Excluir a categoria "${c.nome}"?`)) return;
  const resposta = await fetch(`/api/categorias/${id}`, { method: 'DELETE' });
  if (resposta.ok) {
    mostrarToast('Categoria excluída', 'sucesso');
    recarregarPagina();
  } else {
    const { erro } = await resposta.json().catch(() => ({}));
    mostrarToast(erro || 'Erro ao excluir', 'erro');
  }
}

/* ---------- Produtos ---------- */

function renderProdutos() {
  // Vírgula (ou ponto e vírgula) separa várias buscas: "CM-037, CM-101" mostra
  // os dois cintos. Basta o produto bater com um dos termos.
  const termos = filtroTexto.toLowerCase().split(/[,;]/).map((t) => t.trim()).filter(Boolean);
  const q = termos.join(', ');

  const porCategoria = new Map(categorias.map((c) => [c.id, []]));
  const semCategoria = [];
  for (const p of produtos) {
    if (porCategoria.has(p.categoriaId)) porCategoria.get(p.categoriaId).push(p);
    else semCategoria.push(p);
  }

  const categoriasFiltradas = filtroCategoria
    ? categorias.filter((c) => c.id === filtroCategoria)
    : categorias;
  const mostrarSemCategoria = !filtroCategoria && semCategoria.length;

  const passaFiltros = (p) =>
    (!q || termos.some((t) => p.nome.toLowerCase().includes(t) || p.codigo.toLowerCase().includes(t)))
    && (!filtroPendentes || pendencias(p).length > 0);

  const totalPendentes = produtos.filter((p) => pendencias(p).length > 0).length;
  qtdPendentes.textContent = totalPendentes;
  labelPendentes.classList.toggle('tem-pendentes', totalPendentes > 0);

  let totalVisiveis = 0;
  let html = '';
  // Arrastar para reordenar só faz sentido sem busca por texto nem filtro de
  // pendentes: a lista exibida é parcial e mover um card seria ambíguo.
  const listaParcial = !!q || filtroPendentes;
  const arrastavel = !listaParcial;
  for (const cat of categoriasFiltradas) {
    const todosDaCategoria = (porCategoria.get(cat.id) || [])
      .slice()
      .sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));
    const itens = todosDaCategoria.filter(passaFiltros);
    // No filtro de pendentes, categoria sem nada pendente nem aparece.
    if (filtroPendentes && !itens.length) continue;
    totalVisiveis += itens.length;
    const todosAtivos = todosDaCategoria.length > 0 && todosDaCategoria.every((p) => p.ativo !== false);
    const btnBulk = todosDaCategoria.length
      ? `<button class="botao botao-fantasma grupo-btn-bulk" data-bulk-catid="${cat.id}" data-bulk-ativo="${todosAtivos ? 'false' : 'true'}">${todosAtivos ? 'Desativar todos' : 'Ativar todos'}</button>`
      : '';
    // Renumerar só faz sentido com prefixo, com produtos e sem busca/filtro de
    // texto (a renumeração segue a ordem real, não a lista parcial exibida).
    const btnRenumerar = (cat.prefixoCodigo && todosDaCategoria.length && !listaParcial)
      ? `<button class="botao botao-fantasma grupo-btn-renumerar" data-renumerar-catid="${cat.id}">Renumerar códigos</button>`
      : '';
    html += `
      <section class="grupo">
        <h3 class="grupo-titulo">
          ${esc(cat.nome)}
          <span class="grupo-contador">${itens.length}</span>
          ${btnBulk}
          ${btnRenumerar}
        </h3>
        ${itens.length
          ? `<ul class="lista">${itens.map((p) => itemHtml(p, arrastavel)).join('')}</ul>`
          : '<div class="grupo-vazio">Sem produtos nesta categoria.</div>'}
      </section>
    `;
  }
  if (mostrarSemCategoria) {
    const itensSemCat = semCategoria
      .slice()
      .sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0))
      .filter(passaFiltros);
    totalVisiveis += itensSemCat.length;
    if (itensSemCat.length) {
      html += `
        <section class="grupo grupo-orfao">
          <h3 class="grupo-titulo">
            Sem categoria
            <span class="grupo-contador">${itensSemCat.length}</span>
          </h3>
          <div class="grupo-aviso">Estes produtos foram cadastrados antes do sistema de categorias. Edite cada um para atribuir uma categoria.</div>
          <ul class="lista">${itensSemCat.map((p) => itemHtml(p, arrastavel)).join('')}</ul>
        </section>
      `;
    }
  }
  if (!html) {
    const msg = filtroPendentes && !q
      ? 'Nenhum cinto pendente. Tudo completo para o PDF.'
      : q ? `Nenhum produto encontrado para "${esc(q)}".` : 'Nenhum produto nessa categoria.';
    html = `<div class="vazio">${msg}</div>`;
  }
  const plural = totalVisiveis === 1 ? '' : 's';
  contador.textContent = `${totalVisiveis} produto${plural}`
    + (filtroPendentes ? ` pendente${plural}` : q ? ` encontrado${plural}` : '');
  grupos.innerHTML = html;
  grupos.querySelectorAll('[data-editar]').forEach((el) => {
    el.addEventListener('click', () => editar(el.dataset.editar));
  });
  grupos.querySelectorAll('[data-excluir]').forEach((el) => {
    el.addEventListener('click', () => excluir(el.dataset.excluir));
  });
  grupos.querySelectorAll('[data-duplicar]').forEach((el) => {
    el.addEventListener('click', () => duplicar(el.dataset.duplicar));
  });
  grupos.querySelectorAll('[data-ampliar]').forEach((el) => {
    el.addEventListener('click', () => ampliarFoto(el.dataset.ampliar));
  });
  grupos.querySelectorAll('[data-toggle-ativo]').forEach((el) => {
    el.addEventListener('click', () => alternarAtivo(el.dataset.toggleAtivo));
  });
  grupos.querySelectorAll('[data-bulk-catid]').forEach((el) => {
    el.addEventListener('click', () => alternarAtivosGrupo(el.dataset.bulkCatid, el.dataset.bulkAtivo === 'true'));
  });
  grupos.querySelectorAll('[data-renumerar-catid]').forEach((el) => {
    el.addEventListener('click', () => renumerarCategoria(el.dataset.renumerarCatid));
  });
  ativarDragProdutos();
  atualizarDestaqueEdicao();
  // A lista muda depois de salvar, excluir, ativar, reordenar...: recalcula o
  // que falta sincronizar (sync.js, carregado depois deste arquivo).
  if (typeof agendarPendenciasSync === 'function') agendarPendenciasSync();
}

// Marca na lista o card do produto que está aberto no formulário.
function atualizarDestaqueEdicao() {
  const id = formProduto.elements.id.value;
  grupos.querySelectorAll('.item[data-produto-id]').forEach((el) => {
    el.classList.toggle('item-editando', !!id && el.dataset.produtoId === id);
  });
}

// O que falta num cinto para ele sair completo no PDF. Inativo não entra no
// PDF, então não tem pendência. "Sem cor" cobre tanto o nome da cor quanto o
// círculo de amostra (cor1) vazios.
function pendencias(p) {
  if (p.ativo === false) return [];
  const faltando = [];
  if (!(Number(p.preco) > 0)) faltando.push('Sem preço');
  if (!String(p.nome || '').trim()) faltando.push('Sem nome');
  if (!String(p.nomeCor || '').trim() || !p.cor1) faltando.push('Sem cor');
  if (!p.foto) faltando.push('Sem foto');
  return faltando;
}

function itemHtml(p, arrastavel) {
  const corStyle = fundoAmostra(p.cor1, p.cor2);
  const inativo = p.ativo === false;
  const faltando = pendencias(p);
  return `
    <li class="item${inativo ? ' item-inativo' : ''}" data-produto-id="${p.id}"${arrastavel ? ` data-id="${p.id}"` : ''}>
      ${arrastavel ? '<span class="item-drag" title="Arraste para reordenar">⋮⋮</span>' : ''}
      ${inativo ? '<span class="item-badge">Inativo</span>' : ''}
      <div class="item-foto">
        ${p.foto ? `<img src="${urlFoto(p)}" alt="">` : '<span style="color:#aaa;font-size:11px">sem foto</span>'}
        ${p.foto ? `<button type="button" class="item-lupa" data-ampliar="${p.id}" title="Ver foto grande" aria-label="Ver foto grande">${ICONE_LUPA}</button>` : ''}
      </div>
      <div class="item-linha-codigo">
        <div class="item-codigo">${esc(p.codigo)}</div>
        <button type="button" class="item-duplicar" data-duplicar="${p.id}" title="Novo cadastro com os dados deste cinto (menos código e foto)">${ICONE_DUPLICAR} Duplicar</button>
      </div>
      <div class="item-nome">${esc(p.nome)}</div>
      ${faltando.length ? `<div class="item-pendencias">${faltando.map((t) => `<span class="pendencia">${t}</span>`).join('')}</div>` : ''}
      <div class="item-rodape">
        <div class="item-cor">
          <span class="item-cor-amostra" style="${corStyle}"></span>
          <span class="item-cor-nome">${esc(p.nomeCor || '')}</span>
        </div>
        <div class="item-preco">${formatarPreco(p.preco)}</div>
      </div>
      <div class="item-acoes">
        <button class="botao botao-fantasma" data-toggle-ativo="${p.id}">${inativo ? 'Ativar' : 'Desativar'}</button>
        <button class="botao botao-secundario" data-editar="${p.id}">Editar</button>
        <button class="botao botao-perigo" data-excluir="${p.id}">Excluir</button>
      </div>
    </li>
  `;
}

// SVG em vez do emoji 🔍: o emoji muda de desenho (ou nem aparece) conforme
// a fonte do sistema.
const ICONE_LUPA = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M15.5 15.5 21 21" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';

const ICONE_DUPLICAR = '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" fill="none" stroke="currentColor" stroke-width="2"/></svg>';

/* ---------- Foto ampliada (lupa) ---------- */

const dlgFoto = $('#dlg-foto');
const fotoGrande = $('#foto-grande');
const fotoLegenda = $('#foto-legenda');

const btnFotoAnterior = $('#foto-anterior');
const btnFotoProxima = $('#foto-proxima');
let fotoAmpliadaId = null;

// Ids dos cards com foto, na ordem em que aparecem agora na lista (já com
// busca e filtros aplicados): as setas andam pelo que o usuário está vendo.
function idsComFotoNaTela() {
  return [...grupos.querySelectorAll('[data-ampliar]')].map((el) => el.dataset.ampliar);
}

function ampliarFoto(id) {
  const p = produtos.find((x) => x.id === id);
  if (!p || !p.foto) return;
  fotoAmpliadaId = id;
  fotoGrande.src = urlFoto(p);
  fotoGrande.alt = p.nome || p.codigo;
  const ids = idsComFotoNaTela();
  const pos = ids.indexOf(id);
  const posicao = pos >= 0 && ids.length > 1 ? ` <span class="dlg-foto-posicao">${pos + 1} / ${ids.length}</span>` : '';
  fotoLegenda.innerHTML = `<strong>${esc(p.codigo)}</strong> ${esc(p.nome)}${p.nomeCor ? ` · ${esc(p.nomeCor)}` : ''}${posicao}`;
  btnFotoAnterior.disabled = pos <= 0;
  btnFotoProxima.disabled = pos < 0 || pos >= ids.length - 1;
  if (!dlgFoto.open) dlgFoto.showModal();
}

function andarFoto(passo) {
  const ids = idsComFotoNaTela();
  const proximo = ids[ids.indexOf(fotoAmpliadaId) + passo];
  if (proximo) ampliarFoto(proximo);
}

btnFotoAnterior.addEventListener('click', () => andarFoto(-1));
btnFotoProxima.addEventListener('click', () => andarFoto(1));
dlgFoto.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft') { e.preventDefault(); andarFoto(-1); }
  if (e.key === 'ArrowRight') { e.preventDefault(); andarFoto(1); }
});

$('#foto-fechar').addEventListener('click', () => dlgFoto.close());
// Clique no fundo escurecido (fora do quadro da foto) fecha. O alvo só é o
// próprio <dialog> nesse caso, porque o conteúdo inteiro está no .dlg-foto-corpo.
dlgFoto.addEventListener('click', (e) => { if (e.target === dlgFoto) dlgFoto.close(); });

let dragProdId = null;

// Drag-and-drop dos cards de produto. Só reordena DENTRO da mesma categoria
// (mesma <ul class="lista">); arrastar para outra categoria é ignorado.
function ativarDragProdutos() {
  grupos.querySelectorAll('.item[data-id]').forEach((el) => {
    // O card só fica arrastável enquanto o handle (⋮⋮) está pressionado - assim
    // arrastar o corpo do card não move nada, só a "alça" no canto superior.
    const handle = el.querySelector('.item-drag');
    if (handle) {
      handle.addEventListener('mousedown', () => { el.draggable = true; });
      handle.addEventListener('mouseup', () => { el.draggable = false; });
    }
    el.addEventListener('dragstart', (e) => {
      dragProdId = el.dataset.id;
      el.classList.add('arrastando');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', el.dataset.id);
    });
    el.addEventListener('dragend', () => {
      el.draggable = false;
      el.classList.remove('arrastando');
      grupos.querySelectorAll('.item.alvo-drop').forEach((x) => x.classList.remove('alvo-drop'));
      dragProdId = null;
    });
    el.addEventListener('dragover', (e) => {
      e.preventDefault();
      if (!dragProdId || el.dataset.id === dragProdId) return;
      const origem = grupos.querySelector(`.item[data-id="${dragProdId}"]`);
      if (!origem || origem.closest('.lista') !== el.closest('.lista')) return;
      grupos.querySelectorAll('.item.alvo-drop').forEach((x) => x.classList.remove('alvo-drop'));
      el.classList.add('alvo-drop');
    });
    el.addEventListener('drop', async (e) => {
      e.preventDefault();
      const origemId = dragProdId;
      const destinoId = el.dataset.id;
      if (!origemId || origemId === destinoId) return;
      const lista = el.closest('.lista');
      const origemEl = grupos.querySelector(`.item[data-id="${origemId}"]`);
      if (!origemEl || origemEl.closest('.lista') !== lista) return; // categorias diferentes
      const idsCategoria = Array.from(lista.querySelectorAll('.item')).map((x) => x.dataset.id);
      const nova = idsCategoria.filter((id) => id !== origemId);
      nova.splice(nova.indexOf(destinoId), 0, origemId);
      await reordenarProdutos(nova);
    });
  });
}

// Reconstrói a ordem global substituindo, in-place, os produtos da categoria
// reordenada pela nova sequência - preservando a posição relativa das demais
// categorias - e envia a lista COMPLETA para não arriscar perda de dados.
async function reordenarProdutos(novaOrdemCategoria) {
  const fila = [...novaOrdemCategoria];
  const setCat = new Set(novaOrdemCategoria);
  const global = [...produtos].sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));
  const ordemIds = global.map((p) => (setCat.has(p.id) ? fila.shift() : p.id));
  const resposta = await fetch('/api/produtos/reordenar', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ordemIds }),
  });
  if (resposta.ok) carregar();
  else mostrarToast('Erro ao reordenar', 'erro');
}

/* ---------- Introdução ---------- */

function preencherIntro(intro) {
  formIntro.elements.marca.value = intro.marca || '';
  formIntro.elements.subtitulo.value = intro.subtitulo || '';
  formIntro.elements.texto.value = intro.texto || '';
  formIntro.elements.ano.value = intro.ano || new Date().getFullYear();
  formIntro.elements.instagram.value = intro.contato?.instagram || '';
  formIntro.elements.whatsapp.value = intro.contato?.whatsapp || '';
}

formIntro.addEventListener('submit', async (e) => {
  e.preventDefault();
  const dados = {
    marca: formIntro.elements.marca.value,
    subtitulo: formIntro.elements.subtitulo.value,
    texto: formIntro.elements.texto.value,
    ano: Number(formIntro.elements.ano.value) || new Date().getFullYear(),
    contato: {
      instagram: formIntro.elements.instagram.value,
      whatsapp: formIntro.elements.whatsapp.value,
    },
  };
  const resposta = await fetch('/api/intro', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(dados),
  });
  if (resposta.ok) {
    mostrarToast('Introdução salva', 'sucesso');
    recarregarPagina();
  } else {
    mostrarToast('Erro ao salvar introdução', 'erro');
  }
});

/* ---------- Upload ---------- */

async function uploadArquivo(file, tipo, codigo) {
  const fd = new FormData();
  fd.append('arquivo', file);
  const qs = codigo ? `?codigo=${encodeURIComponent(codigo)}` : '';
  const resposta = await fetch(`/api/upload/${tipo}${qs}`, { method: 'POST', body: fd });
  if (!resposta.ok) throw new Error('Falha no upload');
  return resposta.json();
}

function codigoPreenchidoOuAvisa() {
  if (!selectCategoriaProduto.value) {
    mostrarToast('Escolha a categoria antes do upload', 'erro');
    selectCategoriaProduto.focus();
    return null;
  }
  const numero = formProduto.elements.codigo.value.trim();
  if (!numero) {
    mostrarToast('Preencha o código do produto antes do upload', 'erro');
    formProduto.elements.codigo.focus();
    return null;
  }
  // A foto precisa seguir o código completo (prefixo da categoria + número),
  // igual ao que o salvamento monta em prefixoAtual + numero. Sem o prefixo,
  // a foto era salva só com o número (ex.: 137.png em vez de CF-137.png).
  return prefixoAtual + numero;
}

arquivoFoto.addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const codigo = codigoPreenchidoOuAvisa();
  if (!codigo) {
    arquivoFoto.value = '';
    return;
  }
  try {
    const { caminho } = await uploadArquivo(file, 'foto', codigo);
    formProduto.elements.foto.value = caminho;
    previewFoto.innerHTML = `<img src="${caminho}?t=${Date.now()}">`;
    // O arquivo no disco já foi trocado (mesmo antes de salvar). Num cinto
    // existente, o card passa a mostrar a foto nova já, mesmo se a edição for
    // cancelada; num cadastro novo, o carimbo é dado ao salvar.
    fotoEnviadaNoForm = true;
    const idEditando = formProduto.elements.id.value;
    if (idEditando) {
      versaoFotoProduto.set(idEditando, Date.now());
      renderProdutos();
    }
  } catch (err) {
    mostrarToast('Erro no upload da foto', 'erro');
  }
});

/* ---------- Cores do produto ---------- */

// Atualiza o círculo de prévia conforme cor1, cor2 e o toggle "duas cores".
function atualizarPreviewCor() {
  const c1 = inputCor1.value;
  const c2 = usarCor2.checked ? inputCor2.value : '';
  previewCor.style.cssText = fundoAmostra(c1, c2);
}

usarCor2.addEventListener('change', () => {
  cor2Wrap.hidden = !usarCor2.checked;
  atualizarPreviewCor();
});
inputCor1.addEventListener('input', atualizarPreviewCor);
inputCor1.addEventListener('change', atualizarPreviewCor);
inputCor2.addEventListener('input', atualizarPreviewCor);
inputCor2.addEventListener('change', atualizarPreviewCor);

// Conta-gota: amostra a cor de um pixel da foto do produto já carregada.
// alvoContaGota guarda qual input ('cor1'/'cor2') receberá a cor no próximo
// clique sobre a foto.
let alvoContaGota = null;

document.querySelectorAll('[data-conta-gota]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const img = previewFoto.querySelector('img');
    if (!img) {
      mostrarToast('Carregue a foto do produto antes de usar o conta-gota', 'erro');
      return;
    }
    alvoContaGota = btn.dataset.contaGota;
    previewFoto.classList.add('amostrando');
    mostrarToast('Clique na foto para escolher a cor', 'sucesso');
  });
});

// Lê a cor RGB de um pixel da foto a partir do clique, considerando o
// letterbox do object-fit: contain. Pixels transparentes (PNG sem fundo)
// são ignorados para não amostrar o "vazio" em vez do couro.
function corDoPixel(img, ev) {
  const rect = img.getBoundingClientRect();
  const escala = Math.min(rect.width / img.naturalWidth, rect.height / img.naturalHeight);
  const larguraExibida = img.naturalWidth * escala;
  const alturaExibida = img.naturalHeight * escala;
  const offsetX = (rect.width - larguraExibida) / 2;
  const offsetY = (rect.height - alturaExibida) / 2;
  const x = (ev.clientX - rect.left - offsetX) / escala;
  const y = (ev.clientY - rect.top - offsetY) / escala;
  if (x < 0 || y < 0 || x >= img.naturalWidth || y >= img.naturalHeight) return null;

  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const [r, g, b, a] = ctx.getImageData(Math.floor(x), Math.floor(y), 1, 1).data;
  if (a === 0) return null;
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
}

previewFoto.addEventListener('click', (ev) => {
  if (!alvoContaGota) return;
  const img = previewFoto.querySelector('img');
  if (!img) return;
  const cor = corDoPixel(img, ev);
  if (!cor) {
    mostrarToast('Pixel transparente - clique sobre o produto', 'erro');
    return;
  }
  if (alvoContaGota === 'cor2' && !usarCor2.checked) {
    usarCor2.checked = true;
    cor2Wrap.hidden = false;
  }
  (alvoContaGota === 'cor2' ? inputCor2 : inputCor1).value = cor;
  atualizarPreviewCor();
  alvoContaGota = null;
  previewFoto.classList.remove('amostrando');
});

/* ---------- Produto (formulário) ---------- */

formProduto.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!categorias.length) {
    mostrarToast('Crie uma categoria antes de cadastrar produtos', 'erro');
    return;
  }
  const categoriaId = formProduto.elements.categoriaId.value;
  if (!categoriaId) {
    mostrarToast('Escolha uma categoria para o produto', 'erro');
    return;
  }
  const dados = {
    categoriaId,
    codigo: prefixoAtual + formProduto.elements.codigo.value,
    nome: formProduto.elements.nome.value,
    descricao: formProduto.elements.descricao.value,
    preco: Number(formProduto.elements.preco.value) || 0,
    nomeCor: formProduto.elements.nomeCor.value,
    foto: formProduto.elements.foto.value,
    cor1: inputCor1.value,
    cor2: usarCor2.checked ? inputCor2.value : '',
  };
  const id = formProduto.elements.id.value;
  const url = id ? `/api/produtos/${id}` : '/api/produtos';
  const metodo = id ? 'PUT' : 'POST';
  const resposta = await fetch(url, {
    method: metodo,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(dados),
  });
  if (resposta.ok) {
    // Sem reload: a lista é re-renderizada no lugar e a rolagem fica onde está.
    // Num cadastro novo mantém a categoria e já sugere o próximo código, para
    // cadastrar vários em sequência; numa edição volta para onde estava o card
    // (ou vai até o lugar novo, se o número mudou).
    mostrarToast(id ? 'Produto atualizado' : 'Produto cadastrado', 'sucesso');
    const salvo = await resposta.json().catch(() => null);
    const trocouFoto = fotoEnviadaNoForm;
    let mudouDeLugar = false;
    limparForm();
    if (salvo && salvo.id) {
      // Atualiza só este cinto, com o registro exatamente como o servidor
      // gravou. As outras fotos mantêm o mesmo endereço e saem do cache, sem
      // piscar; só a deste ganha carimbo novo, e só se a foto foi trocada.
      const idx = produtos.findIndex((p) => p.id === salvo.id);
      mudouDeLugar = idx >= 0 && produtos[idx].ordem !== salvo.ordem;
      if (idx >= 0) produtos[idx] = salvo;
      else produtos.push(salvo);
      // Ao encaixar o cinto no lugar do número dele, o servidor pode ter
      // empurrado os vizinhos: busca a posição atual de todos.
      if (mudouDeLugar || idx < 0) {
        const lista = await fetch('/api/produtos').then((r) => (r.ok ? r.json() : null)).catch(() => null);
        if (lista) produtos = lista;
      }
      // Cinto existente já ganhou carimbo no envio da foto; aqui só o novo.
      if (trocouFoto && !id) versaoFotoProduto.set(salvo.id, Date.now());
      popularSelectsCategoria(); // contadores por categoria (cadastro novo)
      renderProdutos();
      atualizarEstadoForm();
    } else {
      // Resposta inesperada: recarrega tudo do servidor, como antes.
      versaoFotos = Date.now();
      await carregar();
    }
    if (id) {
      // Mudou de número: mostra o card no lugar novo em vez de voltar ao antigo.
      const card = mudouDeLugar && grupos.querySelector(`.item[data-produto-id="${id}"]`);
      if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      else if (scrollAntesDeEditar !== null) window.scrollTo({ top: scrollAntesDeEditar, behavior: 'smooth' });
    } else {
      selectCategoriaProduto.value = categoriaId;
      atualizarPrefixoCodigo(categoriaId);
      atualizarEstadoForm();
      sugerirCodigo();
    }
    scrollAntesDeEditar = null;
  } else {
    const erroBody = await resposta.json().catch(() => ({}));
    // 409: código duplicado. Oferece a sugestão (próximo código da categoria).
    if (resposta.status === 409 && erroBody.sugestao) {
      const usar = confirm(`${erroBody.erro}\n\nUsar o próximo código disponível: "${erroBody.sugestao}"?`);
      if (usar) {
        const sugestaoNum = prefixoAtual && erroBody.sugestao.startsWith(prefixoAtual)
          ? erroBody.sugestao.slice(prefixoAtual.length)
          : erroBody.sugestao;
        formProduto.elements.codigo.value = sugestaoNum;
        formProduto.elements.codigo.focus();
        mostrarToast(`Código alterado para ${erroBody.sugestao}. Clique em salvar novamente.`, 'sucesso');
      }
    } else if (resposta.status === 409) {
      // Conflito mas sem sugestão (categoria sem prefixo definido)
      alert(erroBody.erro || 'Código já existe.');
    } else {
      mostrarToast(erroBody.erro || 'Erro ao salvar produto', 'erro');
    }
  }
});

selectCategoriaProduto.addEventListener('change', () => {
  atualizarPrefixoCodigo(selectCategoriaProduto.value);
  atualizarEstadoForm();
  sugerirCodigo();
});

formProduto.elements.codigo.addEventListener('input', atualizarEstadoForm);

function atualizarPrefixoCodigo(categoriaId) {
  const cat = categorias.find((c) => c.id === categoriaId);
  prefixoAtual = (cat && cat.prefixoCodigo) ? cat.prefixoCodigo : '';
  document.getElementById('codigo-prefixo-exibido').textContent = prefixoAtual;
}

async function sugerirCodigo() {
  // Só sugere ao criar produto novo, e só se o campo de código estiver vazio.
  if (formProduto.elements.id.value) return;
  if (formProduto.elements.codigo.value.trim()) return;
  const categoriaId = selectCategoriaProduto.value;
  if (!categoriaId) return;
  try {
    const resp = await fetch(`/api/categorias/${categoriaId}/proximo-codigo`);
    if (!resp.ok) return;
    const { codigo } = await resp.json();
    if (codigo) {
      const numero = prefixoAtual && codigo.startsWith(prefixoAtual)
        ? codigo.slice(prefixoAtual.length)
        : codigo;
      formProduto.elements.codigo.value = numero;
      atualizarEstadoForm();
    }
  } catch {}
}

btnLimpar.addEventListener('click', cancelarForm);

function cancelarForm() {
  if (!podeDescartarForm()) return;
  limparForm();
  scrollAntesDeEditar = null;
}

/* ---------- Alterações não salvas + atalhos ---------- */

// Valores do formulário no mesmo formato em que o submit os salva.
function valoresForm() {
  return {
    categoriaId: formProduto.elements.categoriaId.value,
    codigo: prefixoAtual + formProduto.elements.codigo.value,
    nome: formProduto.elements.nome.value,
    descricao: formProduto.elements.descricao.value,
    preco: Number(formProduto.elements.preco.value) || 0,
    nomeCor: formProduto.elements.nomeCor.value,
    foto: formProduto.elements.foto.value,
    cor1: inputCor1.value.toLowerCase(),
    cor2: usarCor2.checked ? inputCor2.value.toLowerCase() : '',
  };
}

function formAlterado() {
  const atual = valoresForm();
  const id = formProduto.elements.id.value;
  if (id) {
    const p = produtos.find((x) => x.id === id);
    if (!p) return false;
    // Mesmos padrões que editar() usa ao preencher o formulário.
    const salvo = {
      categoriaId: p.categoriaId || '',
      codigo: p.codigo,
      nome: p.nome || '',
      descricao: (p.descricao || '').replace(/\r\n/g, '\n'),
      preco: Number(p.preco) || 0,
      nomeCor: p.nomeCor || '',
      foto: p.foto || '',
      cor1: (p.cor1 || '#3b2416').toLowerCase(),
      cor2: (p.cor2 || '').toLowerCase(),
    };
    return Object.keys(salvo).some((k) => salvo[k] !== atual[k]);
  }
  // Cadastro novo: categoria e código são sugeridos pelo sistema e as cores têm
  // valor padrão, então só conta o que a pessoa digitou ou enviou.
  return !!(atual.nome.trim() || atual.descricao.trim() || atual.preco || atual.nomeCor.trim() || atual.foto);
}

function podeDescartarForm() {
  if (!formAlterado()) return true;
  return confirm('O produto no formulário tem alterações que não foram salvas.\n\nDescartar as alterações?');
}

// Fechar a janela ou recarregar a página com o formulário alterado.
window.addEventListener('beforeunload', (e) => {
  if (formAlterado()) {
    e.preventDefault();
    e.returnValue = '';
  }
});

// Ctrl+S salva o produto; Esc cancela a edição. Com uma janela (dialog) aberta
// os atalhos ficam com ela - Esc fecha a janela, não o formulário.
document.addEventListener('keydown', (e) => {
  const dialogoAberto = !!document.querySelector('dialog[open]');
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault(); // não abre o "Salvar página" do navegador
    if (!dialogoAberto && !btnSalvar.disabled) formProduto.requestSubmit(btnSalvar);
    return;
  }
  if (e.key === 'Escape' && !dialogoAberto && e.target !== buscaProduto) {
    if (!formProduto.elements.id.value && !formAlterado()) return;
    e.preventDefault();
    cancelarForm();
  }
});

// Posição da rolagem quando o usuário clicou em "Editar" num card, para voltar
// até ele depois de salvar. Só é usada na tela estreita: na larga o painel
// rola sozinho e a página nem se mexe.
let scrollAntesDeEditar = null;

const painel = $('.painel');
const topo = $('.topo');

function painelRolaSozinho() {
  return getComputedStyle(painel).overflowY === 'auto';
}

// O painel gruda logo abaixo do cabeçalho; a altura dele muda se os botões
// quebrarem de linha, então é medida em vez de fixa no CSS.
new ResizeObserver(() => {
  document.documentElement.style.setProperty('--altura-topo', `${topo.offsetHeight}px`);
}).observe(topo);

// Carimbo anexado às URLs das fotos: quando muda, o navegador baixa a foto de
// novo em vez de mostrar a antiga do cache - necessário porque a foto nova é
// salva com o mesmo nome (ex.: CM-001.webp). Há dois níveis:
// - versaoFotos: vale para todas; muda quando muitas fotos podem ter mudado
//   (sincronização, importação de pasta).
// - versaoFotoProduto: só de um cinto; muda quando a foto dele é trocada no
//   formulário. Assim salvar um cinto não faz as outras fotos piscarem.
let versaoFotos = Date.now();
const versaoFotoProduto = new Map();
let fotoEnviadaNoForm = false;

function urlFoto(p) {
  return `${p.foto}?v=${Math.max(versaoFotos, versaoFotoProduto.get(p.id) || 0)}`;
}

// A descrição cresce até mostrar o texto inteiro, sem barra de rolagem nem
// alça de redimensionar. Valor trocado por código (editar, duplicar, limpar)
// não dispara 'input', por isso essas funções chamam o ajuste diretamente.
const campoDescricao = formProduto.elements.descricao;
function ajustarAlturaDescricao() {
  campoDescricao.style.height = 'auto';
  // scrollHeight não conta a borda (box-sizing: border-box): +2px das bordas.
  campoDescricao.style.height = `${campoDescricao.scrollHeight + 2}px`;
}
campoDescricao.addEventListener('input', ajustarAlturaDescricao);

function limparForm() {
  formProduto.reset();
  fotoEnviadaNoForm = false;
  ajustarAlturaDescricao();
  formProduto.elements.id.value = '';
  formProduto.elements.foto.value = '';
  prefixoAtual = '';
  document.getElementById('codigo-prefixo-exibido').textContent = '';
  atualizarEstadoForm();
  previewFoto.innerHTML = '';
  previewFoto.classList.remove('amostrando');
  alvoContaGota = null;
  inputCor1.value = '#3b2416';
  inputCor2.value = '#caa472';
  usarCor2.checked = false;
  cor2Wrap.hidden = true;
  atualizarPreviewCor();
  tituloForm.textContent = 'Novo produto';
  btnSalvar.textContent = 'Adicionar produto';
  atualizarDestaqueEdicao();
}

// Abre um cadastro NOVO já preenchido com os dados de outro cinto, para as
// variações do mesmo modelo (outra cor, outro detalhe). Código e foto ficam de
// fora: o código é o próximo livre da categoria e a foto é salva com o nome do
// código, então cada cinto precisa da sua.
function duplicar(id) {
  const p = produtos.find((x) => x.id === id);
  if (!p) return;
  if (!podeDescartarForm()) return;
  limparForm();
  selectCategoriaProduto.value = p.categoriaId || '';
  atualizarPrefixoCodigo(p.categoriaId || '');
  formProduto.elements.nome.value = p.nome || '';
  formProduto.elements.descricao.value = p.descricao || '';
  ajustarAlturaDescricao();
  formProduto.elements.preco.value = p.preco || '';
  formProduto.elements.nomeCor.value = p.nomeCor || '';
  inputCor1.value = p.cor1 || '#3b2416';
  usarCor2.checked = !!p.cor2;
  inputCor2.value = p.cor2 || '#caa472';
  cor2Wrap.hidden = !p.cor2;
  atualizarPreviewCor();
  atualizarEstadoForm();
  tituloForm.textContent = `Novo produto (cópia de ${p.codigo})`;
  mostrarFormProduto();
  sugerirCodigo();
}

function editar(id) {
  const p = produtos.find((x) => x.id === id);
  if (!p) return;
  // "Editar" no mesmo cinto que já está aberto só traz o formulário para a
  // vista - recarregar os campos jogaria fora o que já foi digitado.
  if (formProduto.elements.id.value === id) {
    mostrarFormProduto();
    return;
  }
  if (!podeDescartarForm()) return;
  formProduto.elements.id.value = p.id;
  formProduto.elements.categoriaId.value = p.categoriaId || '';
  atualizarPrefixoCodigo(p.categoriaId || '');
  const codigoNumero = prefixoAtual && p.codigo.startsWith(prefixoAtual)
    ? p.codigo.slice(prefixoAtual.length)
    : p.codigo;
  formProduto.elements.codigo.value = codigoNumero;
  formProduto.elements.nome.value = p.nome;
  formProduto.elements.descricao.value = p.descricao;
  ajustarAlturaDescricao();
  formProduto.elements.preco.value = p.preco;
  formProduto.elements.nomeCor.value = p.nomeCor;
  formProduto.elements.foto.value = p.foto;
  previewFoto.innerHTML = p.foto ? `<img src="${urlFoto(p)}">` : '';
  inputCor1.value = p.cor1 || '#3b2416';
  usarCor2.checked = !!p.cor2;
  inputCor2.value = p.cor2 || '#caa472';
  cor2Wrap.hidden = !p.cor2;
  atualizarPreviewCor();
  atualizarEstadoForm();
  tituloForm.textContent = `Editando: ${p.nome || p.codigo}`;
  btnSalvar.textContent = 'Salvar alterações';
  atualizarDestaqueEdicao();
  mostrarFormProduto();
}

// Leva o formulário de produto para a vista e pisca o bloco. Na tela larga só
// o painel da esquerda rola (a lista fica onde está); na estreita, em que o
// painel fica empilhado acima da lista, sobe a página e guarda a posição para
// voltar ao card depois de salvar.
function mostrarFormProduto() {
  if (painelRolaSozinho()) {
    painel.scrollTo({ top: 0, behavior: 'smooth' });
  } else {
    if (scrollAntesDeEditar === null) scrollAntesDeEditar = window.scrollY;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  const bloco = formProduto.closest('.bloco');
  setTimeout(() => {
    bloco.classList.remove('bloco-flash');
    void bloco.offsetWidth; // reinicia animação se chamar editar() duas vezes seguidas
    bloco.classList.add('bloco-flash');
    bloco.addEventListener('animationend', () => bloco.classList.remove('bloco-flash'), { once: true });
  }, 200);
}

async function excluir(id) {
  if (!confirm('Excluir este produto?')) return;
  const resposta = await fetch(`/api/produtos/${id}`, { method: 'DELETE' });
  if (resposta.ok) {
    mostrarToast('Produto excluído', 'sucesso');
    recarregarPagina();
  } else {
    mostrarToast('Erro ao excluir', 'erro');
  }
}

// Liga/desliga o produto sem recarregar a página: atualiza o estado local e
// re-renderiza a lista. Produto inativo não entra no PDF do catálogo.
async function alternarAtivo(id) {
  const p = produtos.find((x) => x.id === id);
  if (!p) return;
  const novoAtivo = p.ativo === false; // estava inativo? agora ativa
  const resposta = await fetch(`/api/produtos/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ativo: novoAtivo }),
  });
  if (resposta.ok) {
    p.ativo = novoAtivo;
    mostrarToast(novoAtivo ? 'Produto ativado' : 'Produto desativado - fora do PDF', 'sucesso');
    renderProdutos();
  } else {
    mostrarToast('Erro ao alterar status do produto', 'erro');
  }
}

async function alternarAtivosGrupo(categoriaId, ativar) {
  const alvo = produtos.filter((p) => p.categoriaId === categoriaId);
  if (!alvo.length) return;
  // Desativar tira a categoria inteira do PDF: pede confirmação com a lista
  // dos que vão sair. Ativar não pergunta (só devolve cintos ao PDF).
  if (!ativar) {
    const cat = categorias.find((c) => c.id === categoriaId);
    const vaoSair = alvo
      .filter((p) => p.ativo !== false)
      .sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));
    const n = vaoSair.length;
    const ok = await confirmarComCaixa({
      titulo: `Desativar todos - ${cat ? cat.nome : ''}`,
      resumoHtml: `<strong>${n} cinto${n === 1 ? '' : 's'}</strong> ${n === 1 ? 'vai ser desativado e sai' : 'vão ser desativados e saem'} do PDF do catálogo:`,
      itensHtml: vaoSair.map((p) => `<li><strong>${esc(p.codigo)}</strong> <span>${esc(p.nome)}</span></li>`),
      info: 'Nada é apagado: dá para religar depois com "Ativar todos" ou um a um no card.',
      textoCaixa: 'Sim, quero desativar todos os cintos desta categoria',
      textoBotao: 'Desativar todos',
    });
    if (!ok) return;
  }
  // Um PUT por cinto leva alguns segundos numa categoria grande: trava o botão
  // para não disparar de novo no meio. renderProdutos() no fim recria o botão.
  const btnGrupo = grupos.querySelector(`[data-bulk-catid="${categoriaId}"]`);
  if (btnGrupo) {
    btnGrupo.disabled = true;
    btnGrupo.textContent = ativar ? 'Ativando…' : 'Desativando…';
  }
  const resultados = await Promise.all(
    alvo.map((p) =>
      fetch(`/api/produtos/${p.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ativo: ativar }),
      }),
    ),
  );
  const falhas = resultados.filter((r) => !r.ok).length;
  alvo.forEach((p) => { p.ativo = ativar; });
  const n = alvo.length - falhas;
  if (falhas) mostrarToast(`${falhas} produto(s) não puderam ser alterados`, 'erro');
  if (n > 0) mostrarToast(`${n} produto${n > 1 ? 's' : ''} ${ativar ? 'ativado' : 'desativado'}${n > 1 ? 's' : ''}`, 'sucesso');
  renderProdutos();
}

// Janela de confirmação para ações em massa (Renumerar códigos, Desativar
// todos): mostra a lista do que vai mudar e só libera o botão depois de marcar
// a caixa de checagem - Enter ou um clique distraído não bastam.
// resumoHtml e itensHtml já devem vir escapados. Resolve true (confirmou) ou
// false (Cancelar, Esc ou fechar).
const dlgConfirmacao = $('#dlg-confirmacao');
const cfmCheck = $('#cfm-check');
const cfmConfirmar = $('#cfm-confirmar');

cfmCheck.addEventListener('change', () => { cfmConfirmar.disabled = !cfmCheck.checked; });

function confirmarComCaixa({ titulo, resumoHtml, itensHtml, info, textoCaixa, textoBotao }) {
  $('#cfm-titulo').textContent = titulo;
  $('#cfm-resumo').innerHTML = resumoHtml;
  $('#cfm-lista').innerHTML = itensHtml.join('');
  $('#cfm-info').textContent = info;
  $('#cfm-texto-check').textContent = textoCaixa;
  cfmConfirmar.textContent = textoBotao;
  cfmCheck.checked = false;
  cfmConfirmar.disabled = true;

  return new Promise((resolve) => {
    const confirmar = () => {
      if (!cfmCheck.checked) return;
      resolve(true);
      dlgConfirmacao.close('confirmar');
    };
    cfmConfirmar.addEventListener('click', confirmar);
    dlgConfirmacao.addEventListener('close', () => {
      cfmConfirmar.removeEventListener('click', confirmar);
      resolve(false); // sem efeito se já confirmou
    }, { once: true });
    dlgConfirmacao.showModal();
    $('#cfm-lista').scrollTop = 0;
  });
}

function confirmarRenumeracao(cat, plano) {
  const n = plano.mudancas;
  return confirmarComCaixa({
    titulo: `Renumerar códigos - ${cat.nome}`,
    resumoHtml: `<strong>${n} código${n === 1 ? '' : 's'}</strong> ${n === 1 ? 'vai' : 'vão'} mudar, seguindo a ordem atual dos cards:`,
    itensHtml: plano.itens
      .filter((it) => it.mudou)
      .map((it) => `<li><span>${esc(it.de)}</span> → <strong>${esc(it.para)}</strong></li>`),
    info: 'As fotos são renomeadas junto para continuar casando com o código. O código novo aparece no PDF.',
    textoCaixa: 'Sim, conferi a lista e quero renumerar os códigos',
    textoBotao: 'Renumerar códigos',
  });
}

// Renumera os códigos da categoria para ficarem sequenciais e contíguos,
// seguindo a ordem atual dos cards, e renomeia as fotos junto. Mostra a prévia
// "de->para" para o usuário confirmar antes de aplicar (operação visível ao
// cliente: o código aparece no PDF e é o nome do arquivo da foto).
async function renumerarCategoria(categoriaId) {
  const cat = categorias.find((c) => c.id === categoriaId);
  if (!cat) return;

  let plano;
  try {
    const resp = await fetch(`/api/categorias/${categoriaId}/renumerar/preview`);
    if (!resp.ok) {
      const { erro } = await resp.json().catch(() => ({}));
      mostrarToast(erro || 'Erro ao montar a prévia', 'erro');
      return;
    }
    plano = await resp.json();
  } catch {
    mostrarToast('Erro ao montar a prévia', 'erro');
    return;
  }

  if (!plano.mudancas) {
    mostrarToast(`"${cat.nome}" já está numerada em ordem`, 'sucesso');
    return;
  }

  if (!(await confirmarRenumeracao(cat, plano))) return;

  try {
    const resp = await fetch(`/api/categorias/${categoriaId}/renumerar`, { method: 'POST' });
    if (!resp.ok) {
      const { erro } = await resp.json().catch(() => ({}));
      mostrarToast(erro || 'Erro ao renumerar', 'erro');
      return;
    }
    const r = await resp.json();
    let aviso = `${r.mudancas} código(s) renumerado(s)`;
    if (r.ausentes && r.ausentes.length) {
      aviso += ` (${r.ausentes.length} foto(s) não estavam no disco)`;
    }
    mostrarToast(aviso, 'sucesso');
    recarregarPagina();
  } catch {
    mostrarToast('Erro ao renumerar', 'erro');
  }
}

/* ---------- Gerar PDF ---------- */

async function gerarPdf(layout) {
  if (!categorias.length) {
    mostrarToast('Crie ao menos uma categoria antes de gerar PDF', 'erro');
    return;
  }
  const categoriaId = seletorCategoriaPdf.value;
  if (!categoriaId) {
    mostrarToast('Escolha uma categoria para gerar o PDF', 'erro');
    return;
  }
  const btn = layout === '3' ? btnPdf3 : btnPdf2;
  const textoOriginal = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Gerando…';
  try {
    const resposta = await fetch('/api/gerar-pdf', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ layout, categoriaId }),
    });
    if (!resposta.ok) {
      const { erro } = await resposta.json().catch(() => ({}));
      throw new Error(erro || 'Falha na geração');
    }
    const { caminho, arquivo, aviso } = await resposta.json();
    if (aviso) mostrarToast(`PDF gerado, mas: ${aviso}`, 'erro');
    else mostrarToast(`PDF gerado: ${arquivo}`, 'sucesso');
    window.open(caminho, '_blank');
  } catch (err) {
    mostrarToast(err.message || 'Erro ao gerar PDF', 'erro');
  } finally {
    btn.disabled = false;
    btn.textContent = textoOriginal;
  }
}

btnPdf2.addEventListener('click', () => gerarPdf('2'));
btnPdf3.addEventListener('click', () => gerarPdf('3'));

/* ---------- Trocar senha ---------- */

const btnTrocarSenha = $('#btn-trocar-senha');
btnTrocarSenha.addEventListener('click', async () => {
  const senhaAtual = prompt('Senha atual:');
  if (senhaAtual === null) return;
  const senhaNova = prompt('Nova senha (mín. 6 caracteres):');
  if (senhaNova === null) return;
  const senhaNovaConfirma = prompt('Confirme a nova senha:');
  if (senhaNovaConfirma === null) return;
  if (senhaNova !== senhaNovaConfirma) {
    mostrarToast('As senhas não coincidem', 'erro');
    return;
  }
  const resposta = await fetch('/api/auth/trocar-senha', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ senhaAtual, senhaNova }),
  });
  if (resposta.ok) {
    alert('Senha alterada com sucesso!\n\nO navegador ainda guarda a senha antiga da sessão. Feche todas as abas do admin e abra de novo para entrar com a senha nova.');
  } else {
    const { erro } = await resposta.json().catch(() => ({}));
    mostrarToast(erro || 'Erro ao trocar senha', 'erro');
  }
});

/* ---------- Reload ---------- */

// Após salvar/excluir, recarrega a página inteira para garantir que tudo
// que está na tela (incluindo imagens que podem estar em cache) reflita
// o novo estado. Pequeno delay para o toast de sucesso ser visível antes.
// saidaProgramada: recarregamento feito pelo próprio sistema, que não deve
// disparar o lembrete de sincronizar ao fechar a aba (sync.js).
let saidaProgramada = false;
function recarregarPagina() {
  saidaProgramada = true;
  setTimeout(() => location.reload(), 700);
}

/* ---------- Toast ---------- */

let toastTimer = null;
function mostrarToast(msg, tipo = '') {
  toast.textContent = msg;
  toast.className = `toast visivel ${tipo}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.className = `toast ${tipo}`;
  }, 2500);
}

atualizarPreviewCor();
carregar();
