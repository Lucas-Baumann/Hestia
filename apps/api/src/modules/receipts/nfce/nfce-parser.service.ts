import * as cheerio from 'cheerio';
import { AppError } from '../../../lib/errors.js';
import { GenericNfceAdapter } from './generic.adapter.js';
import { MgNfceAdapter } from './mg.adapter.js';
import { SpNfceAdapter } from './sp.adapter.js';
import type { NfceStateAdapter, ParsedNfceReceipt } from './types.js';

/**
 * Prevents SSRF by ensuring server-side NFC-e fetches only target official
 * Brazilian government SEFAZ portals (*.gov.br) over standard HTTP(S) ports.
 */
export function assertAllowedNfceUrl(rawUrl: string): URL {
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    throw new AppError('URL da NFC-e inválida', 400, 'INVALID_NFCE_URL');
  }

  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    throw new AppError('URL da NFC-e deve usar protocolo HTTP ou HTTPS', 400, 'INVALID_NFCE_URL');
  }

  if (parsedUrl.username || parsedUrl.password) {
    throw new AppError('URL da NFC-e não pode conter credenciais embutidas', 400, 'INVALID_NFCE_URL');
  }

  if (parsedUrl.port && parsedUrl.port !== '80' && parsedUrl.port !== '443') {
    throw new AppError('Porta não permitida na URL da NFC-e', 400, 'INVALID_NFCE_URL');
  }

  const hostname = parsedUrl.hostname.toLowerCase();
  if (!hostname.endsWith('.gov.br') || hostname === 'gov.br') {
    throw new AppError(
      'A URL da NFC-e deve pertencer a um portal oficial da SEFAZ (*.gov.br).',
      400,
      'INVALID_NFCE_URL',
    );
  }

  return parsedUrl;
}

async function decodeResponseHtml(response: Response): Promise<string> {
  const contentType = response.headers.get('content-type') ?? '';
  const buffer = await response.arrayBuffer();
  const isLatin1 = /iso-8859-1|windows-1252|latin1/i.test(contentType);
  const decoder = new TextDecoder(isLatin1 ? 'iso-8859-1' : 'utf-8');
  return decoder.decode(buffer);
}

function extractEmbeddedRedirectUrl(html: string, baseUrl: string): string | null {
  const $ = cheerio.load(html);

  const iframeSrc = $('iframe[src]').first().attr('src');
  if (iframeSrc && !iframeSrc.startsWith('javascript:')) {
    try {
      return new URL(iframeSrc, baseUrl).toString();
    } catch {
      // ignore invalid URL
    }
  }

  const metaRefresh = $('meta[http-equiv="refresh" i]').attr('content');
  if (metaRefresh) {
    const match = metaRefresh.match(/url\s*=\s*['"]?([^'"\s;]+)/i);
    if (match?.[1]) {
      try {
        return new URL(match[1], baseUrl).toString();
      } catch {
        // ignore invalid URL
      }
    }
  }

  return null;
}

const SEFAZ_CHALLENGE_REGEX =
  /g-recaptcha|cf-turnstile|componenteCloudflare|h-captcha|reCAPTCHA|cf_chl_opt|challenge-platform|Just a moment|Attention Required/i;

export function isSefazChallengeResponse(status: number, html: string): boolean {
  return status === 403 || status === 429 || SEFAZ_CHALLENGE_REGEX.test(html);
}

export class NfceParserService {
  private readonly adapters: NfceStateAdapter[];

  constructor(adapters?: NfceStateAdapter[]) {
    this.adapters = adapters ?? [
      new MgNfceAdapter(),
      new SpNfceAdapter(),
      new GenericNfceAdapter(),
    ];
  }

  selectAdapter(url: string): NfceStateAdapter {
    const match = this.adapters.find((adapter) => adapter.canHandle(url));
    return match ?? new GenericNfceAdapter();
  }

  parseHtml(html: string, url: string): ParsedNfceReceipt {
    const adapter = this.selectAdapter(url);
    const parsed = adapter.parse(html, url);

    if (parsed.items.length === 0) {
      if (SEFAZ_CHALLENGE_REGEX.test(html)) {
        throw new AppError(
          'O portal da SEFAZ deste estado exige verificação humana (CAPTCHA) para exibir os itens da nota. Use o cadastro manual ou a leitura assistida.',
          422,
          'NFCE_CAPTCHA_REQUIRED',
        );
      }

      throw new AppError(
        'Não foi possível extrair os itens desta NFC-e. Você pode cadastrar a compra manualmente.',
        422,
        'NFCE_PARSE_EMPTY',
      );
    }

    return parsed;
  }

  private async fetchHtml(url: string): Promise<{ html: string; finalUrl: string }> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);

    try {
      const response = await fetch(url, {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'pt-BR,pt;q=0.9',
        },
      });

      const html = await decodeResponseHtml(response);

      if (!response.ok) {
        if (isSefazChallengeResponse(response.status, html)) {
          throw new AppError(
            'O portal da SEFAZ bloqueou a leitura direta (CAPTCHA/Cloudflare). Conclua a verificação no navegador interno.',
            422,
            'NFCE_CAPTCHA_REQUIRED',
          );
        }

        throw new AppError(
          `Portal da SEFAZ retornou status ${response.status}`,
          502,
          'SEFAZ_FETCH_FAILED',
        );
      }

      return { html, finalUrl: response.url || url };
    } finally {
      clearTimeout(timeout);
    }
  }

  async parseFromUrl(url: string): Promise<ParsedNfceReceipt> {
    const parsedUrl = assertAllowedNfceUrl(url);

    try {
      let { html, finalUrl } = await this.fetchHtml(parsedUrl.toString());

      try {
        return this.parseHtml(html, finalUrl);
      } catch (firstErr) {
        // Check if SEFAZ returned an iframe or meta-refresh wrapper page
        const embeddedUrl = extractEmbeddedRedirectUrl(html, finalUrl);
        if (embeddedUrl && embeddedUrl !== finalUrl) {
          const safeEmbeddedUrl = assertAllowedNfceUrl(embeddedUrl);
          const second = await this.fetchHtml(safeEmbeddedUrl.toString());
          html = second.html;
          finalUrl = second.finalUrl;
          return this.parseHtml(html, finalUrl);
        }

        const $ = cheerio.load(html);
        console.warn('[NFC-e Parser] Empty parse diagnostics:', {
          host: parsedUrl.host,
          finalUrl,
          title: $('title').text().trim(),
          htmlLength: html.length,
          hasTabResult: $('#tabResult').length > 0,
          hasIframe: $('iframe').length > 0,
        });

        throw firstErr;
      }
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError(
        'Não foi possível consultar a URL da NFC-e na SEFAZ. Tente novamente ou use o cadastro manual.',
        502,
        'SEFAZ_UNREACHABLE',
      );
    }
  }
}

export const nfceParserService = new NfceParserService();
