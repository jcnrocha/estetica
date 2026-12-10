async function exigirLogin() {
  const { data } = await db.auth.getSession();
  if (!data.session) {
    location.href = 'index.html';
    return false;
  }
  const clinica = await minhaClinica();
  if (!clinica) {
    alert('Este login não está ligado a nenhuma clínica. Fale com o suporte.');
    await sair();
    return false;
  }
  document.title = `${document.title.split(' | ')[0]} | ${clinica.nome}`;
  return true;
}

// ---------- clínica do login (D73) ----------
// lê a clínica uma vez por sessão; o banco (RLS) só devolve a clínica de quem está logado
async function minhaClinica() {
  try {
    const guardada = sessionStorage.getItem('clinica');
    if (guardada) return JSON.parse(guardada);
  } catch (e) { /* sem armazenamento: busca de novo */ }
  const { data, error } = await db
    .from('clinica')
    .select('id, codigo, nome, monograma, subtitulo, foto')
    .maybeSingle();
  if (error || !data) {
    console.error(error);
    return null;
  }
  try {
    sessionStorage.setItem('clinica', JSON.stringify(data));
    localStorage.setItem('codigoClinica', data.codigo); // marca da tela Entrar neste aparelho
  } catch (e) { /* ignora */ }
  return data;
}

async function sair() {
  try { sessionStorage.removeItem('clinica'); } catch (e) { /* ignora */ }
  await db.auth.signOut();
  location.href = 'index.html';
}

function esc(texto) {
  const d = document.createElement('div');
  d.textContent = texto ?? '';
  return d.innerHTML;
}

function iniciais(nome) {
  const p = nome.trim().split(/\s+/);
  return (p[0][0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
}

function idade(dataNasc) {
  if (!dataNasc) return '';
  const hoje = new Date();
  const nasc = new Date(dataNasc + 'T00:00');
  let anos = hoje.getFullYear() - nasc.getFullYear();
  const fezAniversario = hoje >= new Date(hoje.getFullYear(), nasc.getMonth(), nasc.getDate());
  if (!fezAniversario) anos--;
  return anos + ' anos';
}

function formatarFone(fone) {
  const n = (fone || '').replace(/\D/g, '');
  if (n.length === 11) return `(${n.slice(0, 2)}) ${n.slice(2, 7)}-${n.slice(7)}`;
  if (n.length === 10) return `(${n.slice(0, 2)}) ${n.slice(2, 6)}-${n.slice(6)}`;
  return fone || '';
}

function formatarData(data) {
  return data ? new Date(data).toLocaleDateString('pt-BR') : '';
}

function formatarCpf(cpf) {
  const n = (cpf || '').replace(/\D/g, '');
  return n.length === 11 ? `${n.slice(0, 3)}.${n.slice(3, 6)}.${n.slice(6, 9)}-${n.slice(9)}` : cpf || '';
}

function formatarMoeda(valor) {
  return Number(valor).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function mascaraMoeda(campo) {
  campo.addEventListener('input', () => {
    const centavos = campo.value.replace(/\D/g, '');
    campo.value = centavos ? formatarMoeda(Number(centavos) / 100) : '';
  });
}

function lerMoeda(campo) {
  const centavos = campo.value.replace(/\D/g, '');
  return centavos ? Number(centavos) / 100 : null;
}

function comprimirImagem(arquivo, ladoMaximo = 1600, qualidade = 0.8) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const escala = Math.min(1, ladoMaximo / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * escala);
      canvas.height = Math.round(img.height * escala);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(img.src);
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Falha ao comprimir'))), 'image/jpeg', qualidade);
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(arquivo);
  });
}

// o caminho ganha a clínica na frente: clinica/paciente/atendimento/arquivo.jpg (Script 50)
async function enviarFoto(caminho, arquivo) {
  const clinica = await minhaClinica();
  caminho = `${clinica.id}/${caminho}`;
  const blob = await comprimirImagem(arquivo);
  const { error } = await db.storage.from('fotos').upload(caminho, blob, { contentType: 'image/jpeg', upsert: true });
  if (error) throw error;
  return caminho;
}

async function linkFoto(caminho) {
  const { data, error } = await db.storage.from('fotos').createSignedUrl(caminho, 3600);
  if (error) throw error;
  return data.signedUrl;
}
