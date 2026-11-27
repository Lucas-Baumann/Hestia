import * as cheerio from 'cheerio';
import { normalizeProductName, type ParsedReceiptItem } from '@hestia/shared';
import {
  cleanWhitespace,
  detectUfFromUrl,
  extractBrazilianDate,
  extractCnpj,
  parseBrazilianNumber,
} from './helpers.js';
import type { NfceStateAdapter, ParsedNfceReceipt } from './types.js';

export class GenericNfceAdapter implements NfceStateAdapter {
  public readonly id = 'generic-html';
  public readonly supportedUfs = ['*'] as const;

  canHandle(_url: string): boolean {
    return true;
  }

  parse(html: string, url: string): ParsedNfceReceipt {
    const $ = cheerio.load(html);
    const fullText = cleanWhitespace($.text());

    const storeName =
      cleanWhitespace($('#u20').first().text()) ||
      cleanWhitespace($('.txtTopo').first().text()) ||
      cleanWhitespace($('.NFCCabecalho_SubTitulo').first().text()) ||
      cleanWhitespace($('h1, h2, h4').first().text()) ||
      'Estabelecimento não identificado';

    const headerText = cleanWhitespace(
      $('#conteudo .txtCenter').text() || $('.txtCenter').text() || fullText,
    );
    const storeCnpj = extractCnpj(headerText) ?? extractCnpj(fullText);

    const items: ParsedReceiptItem[] = [];

    // Standard SEFAZ NFC-e layout (#tabResult tr — used by SP, RJ, PR, SC, RS, SVRS)
    $('#tabResult tr').each((_idx, row) => {
      const $row = $(row);
      const rawName = cleanWhitespace(
        $row.find('.txtTit, .txtTit2').first().text(),
      );
      if (!rawName) return;

      const qtyText = cleanWhitespace($row.find('.Rqtd').text()).replace(/Qtde\.?:/i, '');
      const unitText = cleanWhitespace($row.find('.RUN').text()).replace(/UN:?/i, '');
      const unitPriceText = cleanWhitespace($row.find('.RvlUnit').text()).replace(
        /Vl\.?\s*Unit\.?:/i,
        '',
      );
      const totalPriceText = cleanWhitespace($row.find('.valor').first().text());

      const quantity = parseBrazilianNumber(qtyText) || 1;
      const totalPrice = parseBrazilianNumber(totalPriceText);
      const parsedUnitPrice = parseBrazilianNumber(unitPriceText);
      const unitPrice =
        parsedUnitPrice > 0
          ? parsedUnitPrice
          : quantity > 0
            ? Number((totalPrice / quantity).toFixed(2))
            : totalPrice;

      const normalized = normalizeProductName(rawName);

      items.push({
        rawName,
        canonicalName: normalized.canonicalName,
        normalizedKey: normalized.normalizedKey,
        quantity,
        unit: normalized.unit ?? (unitText ? unitText.toLowerCase() : null),
        unitPrice,
        totalPrice: totalPrice > 0 ? totalPrice : Number((unitPrice * quantity).toFixed(2)),
      });
    });

    const totalText =
      cleanWhitespace($('#totalNota .totalNumb.txtMax').first().text()) ||
      cleanWhitespace($('.totalNumb.txtMax').first().text()) ||
      cleanWhitespace($('#linhaTotal .totalNumb').last().text());

    const parsedTotal = parseBrazilianNumber(totalText);
    const itemsSum = Number(
      items.reduce((acc, item) => acc + item.totalPrice, 0).toFixed(2),
    );
    const totalAmount = parsedTotal > 0 ? parsedTotal : itemsSum;

    return {
      uf: detectUfFromUrl(url),
      adapterUsed: this.id,
      store: {
        name: storeName,
        cnpj: storeCnpj,
        city: null,
      },
      purchasedAt: extractBrazilianDate(fullText),
      totalAmount,
      nfceUrl: url,
      items,
    };
  }
}
