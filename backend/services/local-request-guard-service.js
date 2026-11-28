const { isIP } = require("node:net");

// This is a local transport boundary, not user authentication. Forwarded
// headers never establish trust; a reverse proxy is not a supported deployment.
function ehEnderecoLoopback(endereco) {
  if (typeof endereco !== "string") return false;
  if (isIP(endereco) === 4) return endereco.split(".")[0] === "127";
  if (isIP(endereco) !== 6) return false;

  try {
    const normalizado = new URL(`http://[${endereco}]/`).hostname;
    if (normalizado === "[::1]") return true;
    const mapeado = normalizado.match(/^\[::ffff:([a-f0-9]{1,4}):[a-f0-9]{1,4}\]$/i);
    return Boolean(mapeado && (parseInt(mapeado[1], 16) >> 8) === 127);
  } catch {
    return false;
  }
}

function rejeitar(statusCode) {
  return {
    ok: false,
    statusCode,
    message: statusCode === 400 ? "Requisição inválida." : "Acesso permitido apenas pela aplicação local na mesma origem."
  };
}

function validarRequisicaoLocal(req) {
  if (!ehEnderecoLoopback(req?.socket?.remoteAddress)) return rejeitar(403);

  const host = req?.headers?.host;
  // Only an authority is accepted. URL parsing alone would also accept user
  // info, paths and fragments, which do not belong in an HTTP Host header.
  if (typeof host !== "string" || !/^(?:[a-z0-9.-]+|\[[a-f0-9:.]+\])(?::[0-9]+)?$/i.test(host)) {
    return rejeitar(400);
  }
  if (Array.isArray(req.rawHeaders)) {
    let quantidadeHost = 0;
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      if (req.rawHeaders[i].toLowerCase() === "host") quantidadeHost += 1;
    }
    if (quantidadeHost !== 1) return rejeitar(400);
  }

  let origemLocal;
  try {
    const protocolo = req.socket.encrypted ? "https:" : "http:";
    origemLocal = new URL(`${protocolo}//${host}`);
    const hostname = origemLocal.hostname.replace(/^\[|\]$/g, "");
    if (hostname !== "localhost" && !ehEnderecoLoopback(hostname)) return rejeitar(403);
    const porta = Number(origemLocal.port || (protocolo === "https:" ? 443 : 80));
    if (porta !== req.socket.localPort) return rejeitar(403);
  } catch {
    return rejeitar(400);
  }

  const origem = req.headers.origin;
  if (origem !== undefined) {
    if (typeof origem !== "string" || !/^https?:\/\/[^/?#]+$/i.test(origem)) return rejeitar(403);
    try {
      const parsed = new URL(origem);
      if (parsed.username || parsed.password || parsed.origin !== origemLocal.origin) return rejeitar(403);
    } catch {
      return rejeitar(403);
    }
  }

  // Cross-site navigations and no-cors reads may omit Origin. Browser metadata
  // covers those requests; ordinary same-origin requests and local CLI work.
  const site = req.headers["sec-fetch-site"];
  if (site !== undefined && site !== "same-origin" && site !== "none") return rejeitar(403);

  try {
    const target = req.url;
    if (typeof target !== "string" || !target.startsWith("/") || target.startsWith("//") || /[\x00-\x20\x7f\\]/.test(target)) {
      return rejeitar(400);
    }
    const parsed = new URL(target, origemLocal);
    const pathname = decodeURIComponent(parsed.pathname || "/");
    if (/[\x00-\x1f\x7f\\]/.test(pathname)) return rejeitar(400);
    return { ok: true, pathname };
  } catch {
    return rejeitar(400);
  }
}

module.exports = { ehEnderecoLoopback, validarRequisicaoLocal };
