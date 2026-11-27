import * as cheerio from 'cheerio';
import { normalizeProductName, type ParsedReceiptItem } from '@hestia/shared';
import {
  cleanWhitespace,
  extractBrazilianDate,
  extractCnpj,
  parseBrazilianNumber,
} from './helpers.js';
import { GenericNfceAdapter } from './generic.adapter.js';
import type { NfceStateAdapter, ParsedNfceReceipt } from './types.js';

export class MgNfceAdapter implements NfceStateAdapter {
  public readonly id = 'sefaz-mg';
  public readonly supportedUfs = ['MG'] as const;
  private readonly fallback = new GenericNfceAdapter();

  canHandle(url: string): boolean {
    return /fazenda\.mg\.gov\.br/i.test(url);
  }

  parse(html: string, url: string): ParsedNfceReceipt {
    const $ = cheerio.load(html);
    const rows = $('#myTable tr');

    if (rows.length === 0) {
      const parsed = this.fallback.parse(html, url);
      return { ...parsed, uf: 'MG', adapterUsed: `${this.id}:fallback` };
    }

    const fullText = cleanWhitespace($.text());
    const storeName =
      cleanWhitespace($('thead th h4 b, thead th h4, #u20').first().text()) ||
      'Estabelecimento MG';
    const storeCnpj = extractCnpj(fullText);

    const items: ParsedReceiptItem[] = [];
    rows.each((_idx, row) => {
      const cells = $(row).find('td');
      if (cells.length < 4) return;

      const rawName = cleanWhitespace($(cells[0]).find('h7').text() || $(cells[0]).text())
        .replace(/\(Código:.*?\)/i, '')
        .trim();
      if (!rawName) return;

      const qtyText = cleanWhitespace($(cells[1]).text()).replace(/Qtde.*?:?/i, '');
      const unitText = cleanWhitespace($(cells[2]).text()).replace(/UN:?/i, '');
      const totalText = cleanWhitespace($(cells[3]).text()).replace(/Valor\s*total\s*R\$:?/i, '');

      const quantity = parseBrazilianNumber(qtyText) || 1;
      const totalPrice = parseBrazilianNumber(totalText);
      const unitPrice = quantity > 0 ? Number((totalPrice / quantity).toFixed(2)) : totalPrice;
      const normalized = normalizeProductName(rawName);

      items.push({
        rawName,
        canonicalName: normalized.canonicalName,
        normalizedKey: normalized.normalizedKey,
        quantity,
        unit: normalized.unit ?? (unitText ? unitText.toLowerCase() : null),
        unitPrice,
        totalPrice,
      });
    });

    const totalText = cleanWhitespace($('strong:contains("Valor pago"), .totalNumb').last().text());
    const parsedTotal = parseBrazilianNumber(totalText);
    const itemsSum = Number(items.reduce((acc, item) => acc + item.totalPrice, 0).toFixed(2));

    return {
      uf: 'MG',
      adapterUsed: this.id,
      store: {
        name: storeName,
        cnpj: storeCnpj,
        city: null,
      },
      purchasedAt: extractBrazilianDate(fullText),
      totalAmount: parsedTotal > 0 ? parsedTotal : itemsSum,
      nfceUrl: url,
      items,
    };
  }
}
