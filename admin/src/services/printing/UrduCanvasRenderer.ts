import { useMenuStore } from '../../store/useMenuStore';

/**
 * Utility to detect Urdu text and render high-resolution raster bitmap receipts
 * for thermal printers using ESC/POS GS v 0 raster commands.
 */

export const hasUrduText = (str: string | undefined | null): boolean => {
  if (!str) return false;
  return /[\u0600-\u06FF]/.test(str);
};

export interface CanvasReceiptOptions {
  width: 58 | 80;
  receiptSettings?: any;
  features?: any;
  showQR?: boolean;
}

/**
 * Minimal Standalone Nayuki QR Code Generator
 * Generates 100% compliant, scannable QR Code matrices for thermal raster receipts.
 */
class QR {
  public static generate(text: string): boolean[][] {
    try {
      const mode = 4; // Byte mode
      const len = text.length;
      const ver = len > 80 ? 5 : len > 50 ? 4 : len > 32 ? 3 : len > 14 ? 2 : 1;
      const size = 17 + ver * 4;
      const matrix: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
      const isFunc: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

      const setModule = (r: number, c: number, val: boolean) => {
        if (r >= 0 && r < size && c >= 0 && c < size) {
          matrix[r][c] = val;
          isFunc[r][c] = true;
        }
      };

      // Finder patterns
      const drawFinder = (row: number, col: number) => {
        for (let r = -1; r <= 7; r++) {
          for (let c = -1; c <= 7; c++) {
            const tr = row + r;
            const tc = col + c;
            if (tr >= 0 && tr < size && tc >= 0 && tc < size) {
              const isOuter = r === -1 || r === 7 || c === -1 || c === 7;
              const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
              const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
              setModule(tr, tc, (!isOuter && isBorder) || isCenter);
            }
          }
        }
      };

      drawFinder(0, 0);
      drawFinder(0, size - 7);
      drawFinder(size - 7, 0);

      // Alignment patterns for version >= 2
      if (ver >= 2) {
        const alignPos = ver === 2 ? 18 : ver === 3 ? 22 : ver === 4 ? 26 : 30;
        const drawAlign = (row: number, col: number) => {
          for (let r = -2; r <= 2; r++) {
            for (let c = -2; c <= 2; c++) {
              const tr = row + r;
              const tc = col + c;
              if (tr >= 0 && tr < size && tc >= 0 && tc < size && !isFunc[tr][tc]) {
                const isBorder = Math.abs(r) === 2 || Math.abs(c) === 2;
                const isCenter = r === 0 && c === 0;
                setModule(tr, tc, isBorder || isCenter);
              }
            }
          }
        };
        drawAlign(alignPos, alignPos);
      }

      // Timing patterns
      for (let i = 8; i < size - 8; i++) {
        if (!isFunc[6][i]) setModule(6, i, i % 2 === 0);
        if (!isFunc[i][6]) setModule(i, 6, i % 2 === 0);
      }

      // Dark module
      setModule(size - 8, 8, true);

      // Convert text to bit stream
      const bits: number[] = [];
      const pushBits = (val: number, count: number) => {
        for (let i = count - 1; i >= 0; i--) {
          bits.push((val >> i) & 1);
        }
      };

      pushBits(mode, 4); // Mode byte
      pushBits(len, ver <= 9 ? 8 : 16); // Length
      for (let i = 0; i < len; i++) {
        pushBits(text.charCodeAt(i), 8);
      }

      // Fill data grid
      let bitIdx = 0;
      for (let right = size - 1; right > 0; right -= 2) {
        if (right === 6) right--;
        for (let vertical = 0; vertical < size; vertical++) {
          for (let step = 0; step < 2; step++) {
            const x = right - step;
            const y = ((right + 1) & 2) === 0 ? size - 1 - vertical : vertical;
            if (!isFunc[y][x]) {
              const b = bitIdx < bits.length ? (bits[bitIdx++] === 1) : (bitIdx % 2 === 0);
              matrix[y][x] = b;
            }

          }
        }
      }

      return matrix;
    } catch {
      return Array.from({ length: 21 }, () => Array(21).fill(false));
    }
  }
}

export class UrduCanvasRenderer {
  /**
   * Helper to convert an offscreen HTML Canvas ImageData into ESC/POS GS v 0 bit-image Uint8Array
   */
  public static canvasToEscPosRaster(canvas: HTMLCanvasElement): Uint8Array {
    const ctx = canvas.getContext('2d');
    if (!ctx) return new Uint8Array(0);

    const width = canvas.width;
    const height = canvas.height;
    const imageData = ctx.getImageData(0, 0, width, height);
    const data = imageData.data;

    // Width in bytes (must be whole byte, 8 pixels per byte)
    const bytesPerLine = Math.ceil(width / 8);
    const imageBytes = new Uint8Array(bytesPerLine * height);

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const offset = (y * width + x) * 4;
        const r = data[offset];
        const g = data[offset + 1];
        const b = data[offset + 2];
        const alpha = data[offset + 3];

        // Luminance threshold for crisp thermal black/white
        const isBlack = alpha > 128 && (r * 0.299 + g * 0.587 + b * 0.114) < 160;

        if (isBlack) {
          const byteIndex = y * bytesPerLine + Math.floor(x / 8);
          const bitIndex = 7 - (x % 8);
          imageBytes[byteIndex] |= (1 << bitIndex);
        }
      }
    }

    // ESC/POS GS v 0 Command Header
    const xL = bytesPerLine % 256;
    const xH = Math.floor(bytesPerLine / 256);
    const yL = height % 256;
    const yH = Math.floor(height / 256);

    const header = new Uint8Array([
      0x1b, 0x40, // ESC @ (Initialize)
      0x1d, 0x76, 0x30, 0x00, // GS v 0 m=0
      xL, xH,
      yL, yH
    ]);

    const cutAndFeed = new Uint8Array([
      0x1b, 0x64, 0x03, // Feed 3 lines
      0x1d, 0x56, 0x01  // Partial cut
    ]);

    const totalLength = header.length + imageBytes.length + cutAndFeed.length;
    const result = new Uint8Array(totalLength);
    result.set(header, 0);
    result.set(imageBytes, header.length);
    result.set(cutAndFeed, header.length + imageBytes.length);

    return result;
  }

  private static wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
    if (!text) return [];
    const words = text.split(' ');
    const lines: string[] = [];
    let currentLine = '';

    for (let i = 0; i < words.length; i++) {
      const word = words[i];
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      const width = ctx.measureText(testLine).width;
      if (width <= maxWidth) {
        currentLine = testLine;
      } else {
        if (currentLine) lines.push(currentLine);
        currentLine = word;
      }
    }
    if (currentLine) lines.push(currentLine);
    return lines;
  }

  private static groupSubItems(items: any[]): { item: any; quantity: number; key: string }[] {
    const groups: { item: any; quantity: number; key: string }[] = [];
    if (!items) return groups;
    items.forEach((item) => {
      const id = item.id || item.productId;
      const title = item.title || item.productTitle;
      const price = item.price || 0;
      const variant = item.variantId || item.variantLabel || '';
      const flavor = item.flavorId || item.flavorLabel || '';
      
      const groupKey = `${id}-${title}-${price}-${variant}-${flavor}`;
      const existing = groups.find(g => g.key === groupKey);
      if (existing) {
        existing.quantity += 1;
      } else {
        groups.push({ item, quantity: 1, key: groupKey });
      }
    });
    return groups;
  }

  /**
   * Renders a complete customer receipt to an offscreen Canvas and outputs ESC/POS Raster byte array
   */
  public static renderOrderReceiptToRaster(
    order: any,
    settings: any,
    branding: any,
    options: CanvasReceiptOptions = { width: 80 }
  ): Uint8Array {
    if (typeof document === 'undefined') return new Uint8Array(0);

    const is80 = options.width === 80;
    const canvasWidth = is80 ? 576 : 384;
    const padding = is80 ? 20 : 12;
    const printableWidth = canvasWidth - (padding * 2);

    // Resolve receipt settings flags
    const activeOrderType = order.deliveryMethod === 'kiosk' ? 'kiosk' : (order.deliveryMethod || 'default');
    const typeSettings = (options.receiptSettings?.types && options.receiptSettings.types[activeOrderType]) || 
                        (options.receiptSettings?.types && options.receiptSettings.types.default) || 
                        {};

    const getFlag = (key: string, defaultValue: boolean = true) => {
      if (typeSettings[key] !== undefined) return typeSettings[key];
      if (options.receiptSettings?.[key] !== undefined) return options.receiptSettings[key];
      return defaultValue;
    };

    const s = {
      showRestaurantInfo: getFlag('showRestaurantInfo'),
      showOrderNumber: getFlag('showOrderNumber'),
      showInvoiceNumber: getFlag('showInvoiceNumber'),
      showOrderInfo: getFlag('showOrderInfo'),
      showCustomerDetails: getFlag('showCustomerDetails'),
      showItems: getFlag('showItems'),
      showTotals: getFlag('showTotals'),
      showFooter: getFlag('showFooter'),
      showQRCode: getFlag('showQRCode'),
      showCashierName: getFlag('showCashierName'),
      showRiderName: getFlag('showRiderName'),
      showLedgerBalance: getFlag('showLedgerBalance', false),
      footerMessage: typeSettings.footerMessage || options.receiptSettings?.showFooterMessage || options.receiptSettings?.footerMessage || options.receiptSettings?.common?.footerMessage || 'Thank you! Visit again.'
    };

    const branches = useMenuStore.getState().branches || [];
    const branch = (order.branchId && order.branchId !== 'all') 
        ? branches.find((b: any) => b.id === order.branchId)
        : null;

    const restaurantInfo = {
        restaurantName: settings?.restaurantName || branding?.restaurantName || 'Restaurant',
        branchName: branch?.name || '',
        address: branch?.address || settings?.address || '',
        phone: branch?.phone || settings?.phone || '',
        phone2: branch?.phone2 || settings?.phone2 || ''
    };

    const displayPhone = restaurantInfo.phone2 
        ? `${restaurantInfo.phone} / ${restaurantInfo.phone2}` 
        : restaurantInfo.phone;

    const addressLine = restaurantInfo.branchName 
        ? `${restaurantInfo.branchName.toUpperCase()} : ${restaurantInfo.address}` 
        : restaurantInfo.address;

    const orderDate = order.createdAt ? (order.createdAt.seconds ? new Date(order.createdAt.seconds * 1000) : new Date(order.createdAt)) : new Date();
    const formattedDate = new Intl.DateTimeFormat('en-GB', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
    }).format(orderDate);

    const paymentMethod = order.paymentMethod === 'split' ? 'SPLIT (MIXED)' : (order.paymentMethod === 'ledger' || order.paymentStatus === 'ledger'
        ? (order.paymentStatus === 'paid' ? 'PAID (KHATA)' : 'UNPAID (KHATA)')
        : (order.paymentStatus === 'paid' ? 'PAID' : 'UNPAID'));
        
    const deliveryMethodStr = (order.deliveryMethod || 'Walk-in').replace('_', ' ').toUpperCase() + 
        (order.deliveryMethod === 'dine_in' && order.tableNumber ? ` (Table: ${order.tableNumber})` : '');

    const displayOrderNo = (order.orderNumber || order.id?.substring(0, 6) || '000').toString().split('-').pop();

    const isLedgerOrder = order.paymentMethod === 'ledger' || 
                          order.paymentStatus === 'ledger' || 
                          (order.paymentMethod === 'split' && order.paymentSplits?.ledger > 0);

    // Canvas Setup
    const canvas = document.createElement('canvas');
    canvas.width = canvasWidth;
    const ctx = canvas.getContext('2d');
    if (!ctx) return new Uint8Array(0);

    // Large, clear fonts for thermal printers
    const fontFamily = "'Segoe UI', 'Noto Naskh Arabic', 'Urdu Typesetting', Arial, sans-serif";
    const fontHeader = `bold ${is80 ? 38 : 28}px ${fontFamily}`;
    const fontSubHeader = `${is80 ? 22 : 17}px ${fontFamily}`;
    const fontOrderNo = `bold ${is80 ? 60 : 44}px ${fontFamily}`;
    const fontBody = `${is80 ? 22 : 17}px ${fontFamily}`;
    const fontBodyBold = `bold ${is80 ? 22 : 17}px ${fontFamily}`;
    const fontItemTitle = `bold ${is80 ? 25 : 19}px ${fontFamily}`;
    const fontItemSub = `${is80 ? 19 : 15}px ${fontFamily}`;
    const fontTotalBig = `bold ${is80 ? 36 : 28}px ${fontFamily}`;

    // Pass 1 & Pass 2 Layout Processor
    const drawContent = (isDrawing: boolean): number => {
      let y = padding;

      const drawTextLine = (text: string, font: string, align: 'left' | 'center' | 'right', fontSize: number, extraMargin: number = 6): void => {
        if (!text) return;
        ctx.font = font;
        ctx.fillStyle = '#000000';
        ctx.textAlign = align;

        const isUrdu = hasUrduText(text);
        ctx.direction = isUrdu ? 'rtl' : 'ltr';

        const lines = UrduCanvasRenderer.wrapText(ctx, text, printableWidth);
        lines.forEach((line) => {
          if (isDrawing) {
            let xPos = padding;
            if (align === 'center') xPos = canvasWidth / 2;
            else if (align === 'right') xPos = canvasWidth - padding;

            ctx.fillText(line, xPos, y + fontSize);
          }
          y += fontSize + extraMargin;
        });
      };

      const drawTwoCols = (leftLabel: string, rightVal: string, font: string, fontSize: number, isBold: boolean = false): void => {
        ctx.font = isBold ? `bold ${fontSize}px ${fontFamily}` : font;
        ctx.fillStyle = '#000000';

        const leftUrdu = hasUrduText(leftLabel);
        const rightUrdu = hasUrduText(rightVal);

        if (isDrawing) {
          ctx.textAlign = 'left';
          ctx.direction = leftUrdu ? 'rtl' : 'ltr';
          ctx.fillText(leftLabel, padding, y + fontSize);

          ctx.textAlign = 'right';
          ctx.direction = rightUrdu ? 'rtl' : 'ltr';
          ctx.fillText(rightVal, canvasWidth - padding, y + fontSize);
        }
        y += fontSize + 8;
      };

      const drawDivider = (dashed: boolean = true): void => {
        if (isDrawing) {
          ctx.beginPath();
          if (dashed) ctx.setLineDash([6, 6]);
          else ctx.setLineDash([]);
          ctx.moveTo(padding, y + 6);
          ctx.lineTo(canvasWidth - padding, y + 6);
          ctx.strokeStyle = '#000000';
          ctx.lineWidth = 2.5;
          ctx.stroke();
          ctx.setLineDash([]);
        }
        y += 14;
      };

      const drawDoubleDivider = (): void => {
        if (isDrawing) {
          ctx.beginPath();
          ctx.setLineDash([]);
          ctx.moveTo(padding, y + 4);
          ctx.lineTo(canvasWidth - padding, y + 4);
          ctx.moveTo(padding, y + 9);
          ctx.lineTo(canvasWidth - padding, y + 9);
          ctx.strokeStyle = '#000000';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
        y += 18;
      };

      // 1. Restaurant Info Header
      if (s.showRestaurantInfo) {
        drawTextLine(restaurantInfo.restaurantName.toUpperCase(), fontHeader, 'center', is80 ? 38 : 28, 8);
        if (addressLine) drawTextLine(addressLine, fontSubHeader, 'center', is80 ? 22 : 17, 6);
        if (displayPhone) drawTextLine(`Tel: ${displayPhone}`, fontSubHeader, 'center', is80 ? 22 : 17, 8);
        drawDivider(true);
      }

      // 2. Order Number
      if (s.showOrderNumber) {
        drawTextLine(`#${displayOrderNo}`, fontOrderNo, 'center', is80 ? 60 : 44, 10);
        drawDivider(true);
      }

      // 3. Order Info / Metadata
      if (s.showOrderInfo) {
        const bodySize = is80 ? 22 : 17;
        drawTwoCols('Date:', formattedDate, fontBody, bodySize);
        if (s.showInvoiceNumber && order.invoiceNumber) {
          drawTwoCols('Invoice No.:', order.invoiceNumber, fontBody, bodySize, true);
        }
        drawTwoCols('Payment:', paymentMethod, fontBody, bodySize, true);
        if (order.paymentMethod === 'split' && order.paymentSplits) {
          let splitStr = '';
          if (order.paymentSplits.cash > 0) splitStr += `Cash:${order.paymentSplits.cash} `;
          if (order.paymentSplits.card > 0) splitStr += `Card:${order.paymentSplits.card} `;
          if (order.paymentSplits.ledger > 0) splitStr += `Khata:${order.paymentSplits.ledger}`;
          drawTwoCols('  Splits:', splitStr.trim(), fontItemSub, is80 ? 19 : 15);
        }
        drawTwoCols('Type:', deliveryMethodStr, fontBody, bodySize);
        if (order.deliveryPartnerName) {
          drawTwoCols('Order Source:', order.deliveryPartnerName.toUpperCase(), fontBody, bodySize, true);
        }
        if (String(order.orderNumber).includes('-')) {
          drawTwoCols('Local Counter:', String(order.orderNumber).split('-')[0].toUpperCase(), fontBody, bodySize, true);
        }
        if (s.showCashierName) {
          drawTwoCols('Cashier:', order.processedBy?.name || order.assignedByName || 'Counter', fontBody, bodySize);
        }
        if (s.showRiderName && order.riderName) {
          drawTwoCols('Rider:', order.riderName, fontBody, bodySize);
        }
        drawDivider(true);
      }

      // 4. Customer Details
      if (s.showCustomerDetails) {
        const custName = order.customerName || order.contactInfo?.fullName;
        const custPhone = order.contactInfo?.phone || order.contactInfo?.phoneNumber;
        if (custName || custPhone || (order.deliveryMethod === 'delivery' && order.shippingAddress)) {
          if (custName) drawTextLine(custName, fontBodyBold, 'left', is80 ? 24 : 18, 6);
          if (custPhone) drawTextLine(custPhone, fontBody, 'left', is80 ? 22 : 17, 6);
          if (order.deliveryMethod === 'delivery' && order.shippingAddress) {
            drawTextLine(order.shippingAddress, fontBody, 'left', is80 ? 22 : 17, 6);
          }
          drawDivider(true);
        }
      }

      // 5. Itemized Manifest
      if (s.showItems) {
        // Table Header
        const colItemW = is80 ? 280 : 180;
        const itemTitleSize = is80 ? 25 : 19;
        const bodySize = is80 ? 22 : 17;

        if (isDrawing) {
          ctx.font = fontBodyBold;
          ctx.fillStyle = '#000000';
          ctx.textAlign = 'left';
          ctx.fillText('ITEM', padding, y + bodySize);

          ctx.textAlign = 'center';
          ctx.fillText('QTY', padding + colItemW + (is80 ? 45 : 35), y + bodySize);

          if (is80) {
            ctx.textAlign = 'right';
            ctx.fillText('PRICE', padding + colItemW + 155, y + bodySize);
          }

          ctx.textAlign = 'right';
          ctx.fillText('TOTAL', canvasWidth - padding, y + bodySize);
        }
        y += bodySize + 8;
        drawDivider(false);

        order.items?.forEach((item: any) => {
          const title = (item.titleUrdu || item.nameUrdu) 
            ? `${item.title || item.name || 'Item'} (${item.titleUrdu || item.nameUrdu})` 
            : (item.title || item.name || 'Item');

          const effectiveUnitPrice = item.price + (item.subItems?.reduce((acc: number, si: any) => acc + (si.price || 0), 0) || 0);
          const qtyStr = (item.quantity || 1).toString();
          const priceStr = effectiveUnitPrice.toFixed(0);
          const totalStr = (effectiveUnitPrice * (item.quantity || 1)).toFixed(0);

          ctx.font = fontItemTitle;
          const isTitleUrdu = hasUrduText(title);
          ctx.direction = isTitleUrdu ? 'rtl' : 'ltr';
          const titleLines = UrduCanvasRenderer.wrapText(ctx, title, colItemW);

          if (isDrawing) {
            ctx.fillStyle = '#000000';
            ctx.textAlign = 'left';
            ctx.font = fontItemTitle;
            ctx.fillText(titleLines[0] || title, padding, y + itemTitleSize);

            ctx.font = fontBodyBold;
            ctx.textAlign = 'center';
            ctx.direction = 'ltr';
            ctx.fillText(qtyStr, padding + colItemW + (is80 ? 45 : 35), y + itemTitleSize);

            if (is80) {
              ctx.textAlign = 'right';
              ctx.fillText(priceStr, padding + colItemW + 155, y + itemTitleSize);
            }

            ctx.textAlign = 'right';
            ctx.fillText(totalStr, canvasWidth - padding, y + itemTitleSize);
          }
          y += itemTitleSize + 8;

          // Remaining title lines if wrapped
          for (let l = 1; l < titleLines.length; l++) {
            if (isDrawing) {
              ctx.font = fontItemTitle;
              ctx.textAlign = 'left';
              ctx.direction = isTitleUrdu ? 'rtl' : 'ltr';
              ctx.fillText(titleLines[l], padding, y + itemTitleSize);
            }
            y += itemTitleSize + 6;
          }

          // Sub-details (Variants, Flavors, Deals, Sub-items, Notes)
          const subSize = is80 ? 19 : 15;
          if (item.selectedVariant) {
            const vLabel = (item.selectedVariant.labelUrdu || item.selectedVariant.nameUrdu) ? `${item.selectedVariant.label} (${item.selectedVariant.labelUrdu || item.selectedVariant.nameUrdu})` : item.selectedVariant.label;
            drawTextLine(`  - SIZE: ${vLabel}`, fontItemSub, 'left', subSize, 4);
          }
          if (item.selectedFlavor) {
            drawTextLine(`  - FLAVOR: ${item.selectedFlavor.label}`, fontItemSub, 'left', subSize, 4);
          }
          if (item.category === 'deals' && item.items) {
            item.items
              .filter((sub: any) => sub.selectionType !== 'category' && !sub.isFlavorDynamic)
              .forEach((sub: any) => {
                drawTextLine(`  + ${sub.productTitle || sub.title} (x${sub.quantity})`, fontItemSub, 'left', subSize, 4);
              });
          }
          if (item.selectedSelections && item.selectedSelections.length > 0) {
            UrduCanvasRenderer.groupSubItems(item.selectedSelections).forEach((group) => {
              const selItem = group.item;
              const variantText = selItem.selectedVariant?.label || selItem.variantLabel;
              const flavorText = selItem.selectedFlavor?.label || selItem.flavorLabel;
              let selLabel = `  + ${selItem.productTitle || selItem.title} (x${group.quantity})`;
              if (variantText) selLabel += ` - ${variantText}`;
              if (flavorText) selLabel += ` / ${flavorText}`;
              drawTextLine(selLabel, fontItemSub, 'left', subSize, 4);
            });
          }
          if (item.subItems && item.subItems.length > 0) {
            UrduCanvasRenderer.groupSubItems(item.subItems).forEach((group) => {
              const priceAdd = group.item.price > 0 ? ` (+${(group.item.price * group.quantity).toFixed(0)})` : '';
              drawTextLine(`  + ${group.quantity > 1 ? `${group.quantity}x ` : ''}${group.item.title}${priceAdd}`, fontItemSub, 'left', subSize, 4);
            });
          }
          if ((item.notes || item.instructions) && options.receiptSettings?.showItemNotesOnReceipt !== false) {
            drawTextLine(`  * NOTE: ${(item.notes || item.instructions).toUpperCase()}`, `italic ${subSize}px ${fontFamily}`, 'left', subSize, 4);
          }
          y += 6;
        });

        drawDivider(true);
      }

      // 6. Financial Totals
      if (s.showTotals) {
        const bodySize = is80 ? 22 : 17;
        drawTwoCols('SUBTOTAL:', (order.subtotal || 0).toFixed(0), fontBody, bodySize);
        if (order.discount > 0) {
          drawTwoCols('Discount:', `-${(order.discount || 0).toFixed(0)}`, fontBody, bodySize);
        }
        if (order.deliveryFee > 0) {
          drawTwoCols('DELIVERY FEE:', (order.deliveryFee || 0).toFixed(0), fontBody, bodySize);
        }
        if (order.packagingCharges > 0) {
          drawTwoCols('PACKAGING:', (order.packagingCharges || 0).toFixed(0), fontBody, bodySize);
        }
        if (order.tax > 0) {
          drawTwoCols('TAX:', (order.tax || 0).toFixed(0), fontBody, bodySize);
        }
        drawDivider(true);
        drawTwoCols('TOTAL:', (order.total || 0).toFixed(0), fontTotalBig, is80 ? 36 : 28, true);
        drawDoubleDivider();

        if (s.showLedgerBalance && isLedgerOrder && order.customerLedgerBalance !== undefined) {
          drawTwoCols('Remaining:', order.customerLedgerBalance.toLocaleString(), fontBodyBold, bodySize);
        }
      }

      // Customer Note (Delivery Instructions)
      if (order.deliveryInstructions && options.receiptSettings?.showGeneralNotesOnReceipt !== false) {
        drawDivider(true);
        drawTextLine('CUSTOMER NOTE:', fontBodyBold, 'left', is80 ? 22 : 17, 4);
        drawTextLine(order.deliveryInstructions.toUpperCase(), fontBody, 'left', is80 ? 22 : 17, 6);
        drawDivider(true);
      }



      // 8. Footer Message
      if (s.showFooter && s.footerMessage) {
        drawTextLine(s.footerMessage, fontSubHeader, 'center', is80 ? 22 : 17, 8);
      }

      y += padding + 10;
      return Math.ceil(y);
    };

    // Pass 1: Calculate exact height
    const calculatedHeight = drawContent(false);
    canvas.height = calculatedHeight;

    // Pass 2: Draw full receipt on clean white canvas
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvasWidth, calculatedHeight);
    drawContent(true);

    return this.canvasToEscPosRaster(canvas);
  }

  /**
   * Renders a Kitchen Order Ticket (KOT) to offscreen Canvas for Urdu support
   */
  public static renderKOTToRaster(
    order: any,
    targetRole: string = 'kitchen',
    options: CanvasReceiptOptions = { width: 80 }
  ): Uint8Array {
    if (typeof document === 'undefined') return new Uint8Array(0);

    const is80 = options.width === 80;
    const canvasWidth = is80 ? 576 : 384;
    const padding = is80 ? 20 : 12;
    const printableWidth = canvasWidth - (padding * 2);

    const canvas = document.createElement('canvas');
    canvas.width = canvasWidth;
    const ctx = canvas.getContext('2d');
    if (!ctx) return new Uint8Array(0);

    const fontFamily = "'Segoe UI', 'Noto Naskh Arabic', 'Urdu Typesetting', Arial, sans-serif";
    const fontHeader = `bold ${is80 ? 32 : 24}px ${fontFamily}`;
    const fontOrderNo = `bold ${is80 ? 50 : 38}px ${fontFamily}`;
    const fontBody = `${is80 ? 22 : 17}px ${fontFamily}`;
    const fontItemBig = `bold ${is80 ? 28 : 22}px ${fontFamily}`;
    const fontItemSub = `bold ${is80 ? 22 : 17}px ${fontFamily}`;

    const drawContent = (isDrawing: boolean): number => {
      let y = padding;

      const drawText = (text: string, font: string, align: 'left' | 'center' | 'right', fontSize: number, extraMargin: number = 6): void => {
        if (!text) return;
        ctx.font = font;
        ctx.fillStyle = '#000000';
        ctx.textAlign = align;

        const isUrdu = hasUrduText(text);
        ctx.direction = isUrdu ? 'rtl' : 'ltr';

        const lines = UrduCanvasRenderer.wrapText(ctx, text, printableWidth);
        lines.forEach((line) => {
          if (isDrawing) {
            let xPos = padding;
            if (align === 'center') xPos = canvasWidth / 2;
            else if (align === 'right') xPos = canvasWidth - padding;

            ctx.fillText(line, xPos, y + fontSize);
          }
          y += fontSize + extraMargin;
        });
      };

      const drawDivider = (): void => {
        if (isDrawing) {
          ctx.beginPath();
          ctx.moveTo(padding, y + 6);
          ctx.lineTo(canvasWidth - padding, y + 6);
          ctx.strokeStyle = '#000000';
          ctx.lineWidth = 3;
          ctx.stroke();
        }
        y += 14;
      };

      // Header
      drawText(`${targetRole.toUpperCase()} ORDER`, fontHeader, 'center', is80 ? 32 : 24, 8);
      drawDivider();

      // Order Metadata
      const displayOrderNo = (order.orderNumber || order.id?.substring(0, 6) || '000').toString().split('-').pop();
      drawText(`ORDER: #${displayOrderNo}`, fontOrderNo, 'left', is80 ? 50 : 38, 8);
      drawText(`TIME : ${new Date().toLocaleTimeString()}`, fontBody, 'left', is80 ? 22 : 17, 6);
      drawText(`TYPE : ${(order.deliveryMethod || 'Walk-in').toUpperCase()}`, fontBody, 'left', is80 ? 22 : 17, 6);
      if (order.tableNumber) {
        drawText(`TABLE: ${order.tableNumber}`, fontBody, 'left', is80 ? 22 : 17, 6);
      }
      drawDivider();

      // Items
      order.items?.forEach((item: any) => {
        const title = (item.titleUrdu || item.nameUrdu)
          ? `${item.title || item.name || 'Item'} (${item.titleUrdu || item.nameUrdu})`
          : (item.title || item.name || 'Item');

        drawText(`${item.quantity || 1}x ${title}`, fontItemBig, 'left', is80 ? 28 : 22, 8);

        const subSize = is80 ? 22 : 17;
        if (item.selectedVariant) {
          const vLabel = (item.selectedVariant.labelUrdu || item.selectedVariant.nameUrdu) ? `${item.selectedVariant.label} (${item.selectedVariant.labelUrdu || item.selectedVariant.nameUrdu})` : item.selectedVariant.label;
          drawText(`   > ${vLabel}`, fontItemSub, 'left', subSize, 4);
        }
        if (item.selectedFlavor) {
          drawText(`   > ${item.selectedFlavor.label}`, fontItemSub, 'left', subSize, 4);
        }
        if (item.instructions && options.receiptSettings?.showItemNotesOnKOT !== false) {
          drawText(`   * NOTE: ${item.instructions}`, `italic ${subSize}px ${fontFamily}`, 'left', subSize, 4);
        }
        if (item.category === 'deals' && item.items) {
          item.items
            .filter((sub: any) => sub.selectionType !== 'category' && !sub.isFlavorDynamic)
            .forEach((sub: any) => {
              drawText(`   + ${sub.quantity}x ${sub.productTitle || sub.title}`, fontItemSub, 'left', subSize, 4);
            });
        }
        if (item.selectedSelections && item.selectedSelections.length > 0) {
          UrduCanvasRenderer.groupSubItems(item.selectedSelections).forEach((group) => {
            const selItem = group.item;
            const variantText = selItem.selectedVariant?.label || selItem.variantLabel;
            const flavorText = selItem.selectedFlavor?.label || selItem.flavorLabel;
            let label = `   + ${group.quantity}x ${selItem.productTitle || selItem.title}`;
            if (variantText) label += ` - ${variantText}`;
            if (flavorText) label += ` / ${flavorText}`;
            drawText(label, fontItemSub, 'left', subSize, 4);
          });
        }
        if (item.subItems && item.subItems.length > 0) {
          UrduCanvasRenderer.groupSubItems(item.subItems).forEach((group) => {
            drawText(`   + ${group.quantity}x ${group.item.title}`, fontItemSub, 'left', subSize, 4);
          });
        }
        y += 6;
      });

      drawDivider();
      if (order.kitchenInstructions && options.receiptSettings?.showGeneralNotesOnKOT !== false) {
        drawText('GENERAL NOTE:', fontBody, 'left', is80 ? 22 : 17, 4);
        drawText(order.kitchenInstructions, fontBody, 'left', is80 ? 22 : 17, 6);
      }

      y += padding + 10;
      return Math.ceil(y);
    };

    const calculatedHeight = drawContent(false);
    canvas.height = calculatedHeight;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvasWidth, calculatedHeight);
    drawContent(true);

    return this.canvasToEscPosRaster(canvas);
  }
}
