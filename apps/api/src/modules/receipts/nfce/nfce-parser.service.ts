import { AppError } from '../../../lib/errors.js';
import { GenericNfceAdapter } from './generic.adapter.js';
import { MgNfceAdapter } from './mg.adapter.js';
import { SpNfceAdapter } from './sp.adapter.js';
import type { NfceStateAdapter, ParsedNfceReceipt } from './types.js';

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
      throw new AppError(
        'Não foi possível extrair os itens desta NFC-e. Você pode cadastrar a compra manualmente.',
        422,
        'NFCE_PARSE_EMPTY',
      );
    }

    return parsed;
  }

  async parseFromUrl(url: string): Promise<ParsedNfceReceipt> {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(url);
    } catch {
      throw new AppError('URL da NFC-e inválida', 400, 'INVALID_NFCE_URL');
    }

    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      throw new AppError('URL da NFC-e deve usar protocolo HTTP ou HTTPS', 400, 'INVALID_NFCE_URL');
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);

    try {
      const response = await fetch(parsedUrl.toString(), {
        method: 'GET',
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'pt-BR,pt;q=0.9',
        },
      });

      if (!response.ok) {
        throw new AppError(
          `Portal da SEFAZ retornou status ${response.status}`,
          502,
          'SEFAZ_FETCH_FAILED',
        );
      }

      const html = await response.text();
      return this.parseHtml(html, parsedUrl.toString());
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError(
        'Não foi possível consultar a URL da NFC-e na SEFAZ. Tente novamente ou use o cadastro manual.',
        502,
        'SEFAZ_UNREACHABLE',
      );
    } finally {
      clearTimeout(timeout);
    }
  }
}

export const nfceParserService = new NfceParserService();
