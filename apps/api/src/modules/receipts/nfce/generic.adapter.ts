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

    // 1. Standard SEFAZ NFC-e layout (#tabResult tr or tr[id^="Item"] — SP, RJ, PR, SC, RS, SVRS)
    const standardRows = $('#tabResult tr, tr[id^="Item"]');
    standardRows.each((_idx, row) => {
      const $row = $(row);
      const rawName = cleanWhitespace(
        $row.find('.txtTit, .txtTit2, span[class*="txtTit"]').first().text(),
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

    // 2. Fallback: generic 5-6 column DANFE NFC-e tables (e.g. Código | Descrição | Qtde | UN | Vl Unit | Vl Total)
    if (items.length === 0) {
      $('table tr').each((_idx, row) => {
        const cells = $(row).find('td');
        if (cells.length < 4 || cells.length > 7) return;

        const texts = cells.map((_i, el) => cleanWhitespace($(el).text())).get();
        const lastVal = parseBrazilianNumber(texts[texts.length - 1] ?? '');
        if (lastVal <= 0) return;

        // Find the longest alphabetic cell as product description
        const descCandidate = texts
          .filter((t) => /[a-zA-ZÀ-ÿ]{3,}/.test(t) && !/^(total|valor|tributos|forma|troco|desconto)/i.test(t))
          .sort((a, b) => b.length - a.length)[0];

        if (!descCandidate) return;

        const normalized = normalizeProductName(descCandidate);
        const qtyCandidate = texts
          .slice(1, -1)
          .map((t) => parseBrazilianNumber(t))
          .find((n) => n > 0 && n < 1000);
        const quantity = qtyCandidate ?? 1;
        const unitPrice = quantity > 0 ? Number((lastVal / quantity).toFixed(2)) : lastVal;

        items.push({
          rawName: descCandidate,
          canonicalName: normalized.canonicalName,
          normalizedKey: normalized.normalizedKey,
          quantity,
          unit: normalized.unit,
          unitPrice,
          totalPrice: lastVal,
        });
      });
    }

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
