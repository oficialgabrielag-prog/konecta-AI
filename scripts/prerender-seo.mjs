import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const outputDir = path.resolve('dist');
const baseHtml = await readFile(path.join(outputDir, 'index.html'), 'utf8');

const pages = {
  '/': {
    title: 'KONECTA — Ideias que unem. Pessoas que realizam.',
    description: 'A KONECTA é uma plataforma digital angolana que conecta pessoas, ideias, talentos e organizações. Descubra projetos, comunidades, eventos, vídeos e oportunidades.'
  },
  '/organizations': {
    title: 'Organizações | KONECTA Angola',
    description: 'Descubra organizações, associações, instituições e iniciativas que fazem parte da rede KONECTA em Angola.'
  },
  '/projects': {
    title: 'Projetos | KONECTA Angola',
    description: 'Conheça projetos, iniciativas e soluções partilhadas pela comunidade KONECTA. Descubra ideias e oportunidades de colaboração em Angola.'
  },
  '/challenges': {
    title: 'Desafios | KONECTA Angola',
    description: 'Descubra desafios e oportunidades para apresentar ideias, colaborar e criar impacto em Angola através da KONECTA.'
  },
  '/communities': {
    title: 'Comunidades | KONECTA Angola',
    description: 'Encontre comunidades e grupos para trocar conhecimentos, partilhar interesses e construir ligações na KONECTA.'
  },
  '/events': {
    title: 'Eventos | KONECTA Angola',
    description: 'Acompanhe eventos, encontros e atividades divulgados na plataforma KONECTA em Angola.'
  },
  '/library': {
    title: 'Biblioteca Digital | KONECTA Angola',
    description: 'Explore livros e recursos digitais partilhados na biblioteca digital da KONECTA.'
  },
  '/videos': {
    title: 'Vídeos | KONECTA Angola',
    description: 'Descubra vídeos e conteúdos audiovisuais publicados pela comunidade KONECTA.'
  },
  '/highlights': {
    title: 'Destaques | KONECTA Angola',
    description: 'Veja publicações e conteúdos em destaque na plataforma KONECTA.'
  },
  '/help': {
    title: 'Ajuda e Suporte | KONECTA Angola',
    description: 'Encontre respostas, orientações e apoio para utilizar a plataforma KONECTA.'
  },
  '/privacy': {
    title: 'Política de Privacidade | KONECTA Angola',
    description: 'Consulte a política de privacidade da KONECTA e saiba como a plataforma trata os dados dos utilizadores.'
  }
};

function escapeHtml(value) {
  return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function replaceTag(html, pattern, replacement) {
  return html.replace(pattern, replacement);
}

for (const [route, page] of Object.entries(pages)) {
  const canonical = `https://konectaangola.online${route === '/' ? '/' : route}`;
  let html = baseHtml;
  html = replaceTag(html, /<title>[^<]*[<][/]title>/i, `<title>${escapeHtml(page.title)}</title>`);
  html = replaceTag(html, /<meta[ ]+name="description"[^>]*>/i, `<meta name="description" content="${escapeHtml(page.description)}" />`);
  html = replaceTag(html, /<meta[ ]+property="og:title"[^>]*>/i, `<meta property="og:title" content="${escapeHtml(page.title)}" />`);
  html = replaceTag(html, /<meta[ ]+property="og:description"[^>]*>/i, `<meta property="og:description" content="${escapeHtml(page.description)}" />`);
  html = replaceTag(html, /<meta[ ]+property="og:url"[^>]*>/i, `<meta property="og:url" content="${canonical}" />`);
  html = replaceTag(html, /<meta[ ]+name="twitter:title"[^>]*>/i, `<meta name="twitter:title" content="${escapeHtml(page.title)}" />`);
  html = replaceTag(html, /<meta[ ]+name="twitter:description"[^>]*>/i, `<meta name="twitter:description" content="${escapeHtml(page.description)}" />`);
  html = replaceTag(html, /<link[ ]+rel="canonical"[^>]*>/i, `<link rel="canonical" href="${canonical}" />`);

  const routeDir = route === '/' ? outputDir : path.join(outputDir, route.slice(1));
  await mkdir(routeDir, { recursive: true });
  await writeFile(path.join(routeDir, 'index.html'), html, 'utf8');
}

console.log(`SEO prerendered ${Object.keys(pages).length} public routes.`);
