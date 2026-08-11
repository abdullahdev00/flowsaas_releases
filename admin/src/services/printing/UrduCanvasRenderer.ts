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

  private static imageCache: Map<string, HTMLImageElement> = new Map();

  private static getOrLoadImage(src: string): HTMLImageElement | null {
    if (!src) return null;
    if (this.imageCache.has(src)) {
      const cached = this.imageCache.get(src)!;
      return (cached.complete && cached.naturalWidth > 0) ? cached : null;
    }

    const img = new Image();
    if (!src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.src = src;
    this.imageCache.set(src, img);
    return (img.complete && img.naturalWidth > 0) ? img : null;
  }

  private static getFontSpec(
    typoSettings: any,
    defaultSize: number,
    is80: boolean = true,
    defaultWeight: 'normal' | 'medium' | 'bold' | 'black' = 'bold',
    defaultItalic: boolean = false,
    defaultUpper: boolean = true,
    defaultSpacing: number = 6
  ) {
    const fontFamily = "'Segoe UI', 'Noto Naskh Arabic', 'Urdu Typesetting', Arial, sans-serif";
    
    let fontSize: number;
    if (typoSettings?.fontSize) {
      // Scale Web CSS font size (stored as 11px-38px in ReceiptSettings) to Thermal Canvas resolution (576px/384px)
      const scaleFactor = is80 ? 1.9 : 1.35;
      fontSize = Math.max(is80 ? 16 : 13, Math.round(typoSettings.fontSize * scaleFactor));
    } else {
      fontSize = defaultSize;
    }

    const weight = typoSettings?.fontWeight || defaultWeight;
    const isItalic = typoSettings?.isItalic !== undefined ? typoSettings.isItalic : defaultItalic;
    const isUppercase = typoSettings?.isUppercase !== undefined ? typoSettings.isUppercase : defaultUpper;

    let spacing = defaultSpacing;
    if (typoSettings?.spacing !== undefined && typoSettings.spacing > 0) {
      spacing = Math.max(3, Math.round(typoSettings.spacing * (is80 ? 1.5 : 1.0)));
    }

    const fontWeightStr = weight === 'black' ? '900' : weight === 'bold' ? 'bold' : weight === 'medium' ? '500' : 'normal';
    const italicStr = isItalic ? 'italic ' : '';

    return {
      font: `${italicStr}${fontWeightStr} ${fontSize}px ${fontFamily}`,
      fontSize,
      spacing,
      isUppercase
    };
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
      showLogo: getFlag('showLogo'),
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
      design: options.receiptSettings?.receiptDesign || typeSettings?.receiptDesign || 'classic',
      typography: options.receiptSettings?.typography,
      pagePadding: options.receiptSettings?.pagePadding !== undefined ? options.receiptSettings.pagePadding : (is80 ? 20 : 12),
      showItemNotesOnReceipt: options.receiptSettings?.showItemNotesOnReceipt !== false,
      showGeneralNotesOnReceipt: options.receiptSettings?.showGeneralNotesOnReceipt !== false,
      footerMessage: typeSettings.footerMessage || options.receiptSettings?.showFooterMessage || options.receiptSettings?.footerMessage || options.receiptSettings?.common?.footerMessage || 'Thank you! Visit again.'
    };

    const logoSrc = branding?.logoBase64 || branding?.logoUrl || branding?.logo || settings?.logoBase64 || settings?.logoUrl || settings?.logo || options.receiptSettings?.logoBase64 || options.receiptSettings?.logoUrl || '';

    const padding = s.pagePadding;
    const printableWidth = canvasWidth - (padding * 2);

    const designTypo = s.typography?.[s.design] || {};

    const fRest = this.getFontSpec(designTypo.restaurantName, is80 ? 36 : 26, is80, 'bold', false, true, 8);
    const fAddr = this.getFontSpec(designTypo.addressInfo, is80 ? 20 : 16, is80, 'bold', false, false, 6);
    const fOrderNo = this.getFontSpec(designTypo.orderNumber, is80 ? 56 : 40, is80, 'black', false, true, 10);
    const fOrderInfo = this.getFontSpec(designTypo.orderInfo, is80 ? 20 : 16, is80, 'bold', false, false, 6);
    const fCustInfo = this.getFontSpec(designTypo.customerInfo, is80 ? 22 : 17, is80, 'bold', false, true, 6);
    const fItemTitle = this.getFontSpec(designTypo.itemTitle, is80 ? 24 : 18, is80, 'black', false, false, 6);
    const fItemContent = this.getFontSpec(designTypo.itemContent, is80 ? 20 : 16, is80, 'black', false, false, 6);
    const fItemSub = this.getFontSpec(designTypo.itemSubContent, is80 ? 18 : 14, is80, 'bold', false, false, 4);
    const fFinancial = this.getFontSpec(designTypo.financialRows, is80 ? 20 : 16, is80, 'black', false, false, 6);
    const fTotal = this.getFontSpec(designTypo.totalRow, is80 ? 32 : 25, is80, 'black', false, true, 8);
    const fFooter = this.getFontSpec(designTypo.footerText, is80 ? 20 : 16, is80, 'bold', false, false, 8);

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

    // Pass 1 & Pass 2 Layout Processor
    const drawContent = (isDrawing: boolean): number => {
      let y = padding;

      const drawTextLine = (text: string, fontSpec: any, align: 'left' | 'center' | 'right', overrideSpacing?: number): void => {
        if (!text) return;
        const textToDraw = fontSpec.isUppercase ? text.toUpperCase() : text;
        ctx.font = fontSpec.font;
        ctx.fillStyle = '#000000';
        ctx.textAlign = align;

        const isUrdu = hasUrduText(textToDraw);
        ctx.direction = isUrdu ? 'rtl' : 'ltr';

        const lines = UrduCanvasRenderer.wrapText(ctx, textToDraw, printableWidth);
        const margin = overrideSpacing !== undefined ? overrideSpacing : fontSpec.spacing;
        lines.forEach((line) => {
          if (isDrawing) {
            let xPos = padding;
            if (align === 'center') xPos = canvasWidth / 2;
            else if (align === 'right') xPos = canvasWidth - padding;

            ctx.fillText(line, xPos, y + fontSpec.fontSize);
          }
          y += fontSpec.fontSize + margin;
        });
      };

      const drawTwoCols = (leftLabel: string, rightVal: string, fontSpec: any): void => {
        ctx.font = fontSpec.font;
        ctx.fillStyle = '#000000';

        const leftText = fontSpec.isUppercase ? leftLabel.toUpperCase() : leftLabel;
        const rightText = fontSpec.isUppercase ? rightVal.toUpperCase() : rightVal;

        const leftUrdu = hasUrduText(leftText);
        const rightUrdu = hasUrduText(rightText);

        if (isDrawing) {
          ctx.textAlign = 'left';
          ctx.direction = leftUrdu ? 'rtl' : 'ltr';
          ctx.fillText(leftText, padding, y + fontSpec.fontSize);

          ctx.textAlign = 'right';
          ctx.direction = rightUrdu ? 'rtl' : 'ltr';
          ctx.fillText(rightText, canvasWidth - padding, y + fontSpec.fontSize);
        }
        y += fontSpec.fontSize + fontSpec.spacing;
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

      // 0. Restaurant Logo
      if (s.showLogo && logoSrc) {
        const img = UrduCanvasRenderer.getOrLoadImage(logoSrc);
        const maxLogoHeight = is80 ? 100 : 70;
        const maxLogoWidth = is80 ? 260 : 170;

        if (img) {
          let aspect = img.naturalWidth / (img.naturalHeight || 1);
          let w = maxLogoWidth;
          let h = w / aspect;
          if (h > maxLogoHeight) {
            h = maxLogoHeight;
            w = h * aspect;
          }

          if (isDrawing) {
            const xPos = (canvasWidth - w) / 2;
            ctx.drawImage(img, xPos, y, w, h);
          }
          y += Math.ceil(h) + 12;
        }
      }

      // 1. Restaurant Info Header
      if (s.showRestaurantInfo) {
        drawTextLine(restaurantInfo.restaurantName, fRest, 'center');
        if (addressLine) drawTextLine(addressLine, fAddr, 'center');
        if (displayPhone) drawTextLine(s.design === 'classic' ? `Tel: ${displayPhone}` : displayPhone, fAddr, 'center');
        if (s.design === 'classic') drawDivider(true);
      }

      // 2. Order Number
      if (s.showOrderNumber) {
        if (s.design === 'modern') {
          drawTextLine(`#${displayOrderNo}`, fOrderNo, 'center');
        } else {
          drawTextLine(`#${displayOrderNo}`, fOrderNo, 'center');
          drawDivider(true);
        }
      }

      // 3. Order Info / Metadata
      if (s.showOrderInfo) {
        if (s.design === 'modern' && (s.showOrderNumber || !s.showRestaurantInfo)) {
          drawDivider(true);
        }

        drawTwoCols('Date & Time:', formattedDate, fOrderInfo);
        drawTwoCols('Payment:', paymentMethod, fOrderInfo);

        if (order.paymentMethod === 'split' && order.paymentSplits) {
          let splitStr = '';
          if (order.paymentSplits.cash > 0) splitStr += `Cash:${order.paymentSplits.cash} `;
          if (order.paymentSplits.card > 0) splitStr += `Card:${order.paymentSplits.card} `;
          if (order.paymentSplits.ledger > 0) splitStr += `Khata:${order.paymentSplits.ledger}`;
          drawTwoCols('  Splits:', splitStr.trim(), fItemSub);
        }

        drawTwoCols('Type:', deliveryMethodStr, fOrderInfo);

        if (order.deliveryPartnerName) {
          drawTwoCols('Order Source:', order.deliveryPartnerName.toUpperCase(), fOrderInfo);
        }

        drawTwoCols('Receipt No.:', displayOrderNo, fOrderInfo);

        if (s.showInvoiceNumber && order.invoiceNumber) {
          drawTwoCols('Invoice No.:', order.invoiceNumber, fOrderInfo);
        }

        if (String(order.orderNumber).includes('-')) {
          drawTwoCols('Local Counter:', String(order.orderNumber).split('-')[0].toUpperCase(), fOrderInfo);
        }

        if (s.showCashierName) {
          drawTwoCols('Cashier:', order.processedBy?.name || order.assignedByName || 'Counter', fOrderInfo);
        }

        if (s.showRiderName && order.riderName) {
          drawTwoCols('Rider:', order.riderName, fOrderInfo);
        }

        drawDivider(true);
      }

      // 4. Customer Details
      if (s.showCustomerDetails) {
        const custName = order.customerName || order.contactInfo?.fullName;
        const custPhone = order.contactInfo?.phone || order.contactInfo?.phoneNumber;
        if (custName || custPhone || (order.deliveryMethod === 'delivery' && order.shippingAddress)) {
          if (custName) drawTextLine(custName, fCustInfo, 'left');
          if (custPhone) drawTextLine(custPhone, fOrderInfo, 'left');
          if (order.deliveryMethod === 'delivery' && order.shippingAddress) {
            drawTextLine(order.shippingAddress, fOrderInfo, 'left');
          }
          drawDivider(true);
        }
      }

      // 5. Itemized Manifest
      if (s.showItems) {
        if (s.design === 'modern') {
          order.items?.forEach((item: any) => {
            const title = (item.titleUrdu || item.nameUrdu) 
              ? `${item.title || item.name || 'Item'} (${item.titleUrdu || item.nameUrdu})` 
              : (item.title || item.name || 'Item');

            const effectiveUnitPrice = item.price + (item.subItems?.reduce((acc: number, si: any) => acc + (si.price || 0), 0) || 0);
            const qtyStr = (item.quantity || 1).toString();
            const priceStr = effectiveUnitPrice.toFixed(0);
            const totalStr = (effectiveUnitPrice * (item.quantity || 1)).toFixed(0);

            drawTextLine(title, fItemTitle, 'left', 4);
            drawTwoCols(`  ${qtyStr}x ${priceStr}`, totalStr, fItemContent);

            if (item.selectedVariant) {
              const vLabel = (item.selectedVariant.labelUrdu || item.selectedVariant.nameUrdu) ? `${item.selectedVariant.label} (${item.selectedVariant.labelUrdu || item.selectedVariant.nameUrdu})` : item.selectedVariant.label;
              drawTextLine(`    - SIZE: ${vLabel}`, fItemSub, 'left', 3);
            }
            if (item.selectedFlavor) {
              drawTextLine(`    - FLAVOR: ${item.selectedFlavor.label}`, fItemSub, 'left', 3);
            }
            if (item.category === 'deals' && item.items) {
              item.items
                .filter((sub: any) => sub.selectionType !== 'category' && !sub.isFlavorDynamic)
                .forEach((sub: any) => {
                  drawTextLine(`    + ${sub.productTitle || sub.title} (x${sub.quantity})`, fItemSub, 'left', 3);
                });
            }
            if (item.selectedSelections && item.selectedSelections.length > 0) {
              UrduCanvasRenderer.groupSubItems(item.selectedSelections).forEach((group) => {
                const selItem = group.item;
                const variantText = selItem.selectedVariant?.label || selItem.variantLabel;
                const flavorText = selItem.selectedFlavor?.label || selItem.flavorLabel;
                let selLabel = `    + ${selItem.productTitle || selItem.title} (x${group.quantity})`;
                if (variantText) selLabel += ` - ${variantText}`;
                if (flavorText) selLabel += ` / ${flavorText}`;
                drawTextLine(selLabel, fItemSub, 'left', 3);
              });
            }
            if (item.subItems && item.subItems.length > 0) {
              UrduCanvasRenderer.groupSubItems(item.subItems).forEach((group) => {
                const priceAdd = group.item.price > 0 ? ` (+${(group.item.price * group.quantity).toFixed(0)})` : '';
                drawTextLine(`    + ${group.quantity > 1 ? `${group.quantity}x ` : ''}${group.item.title}${priceAdd}`, fItemSub, 'left', 3);
              });
            }
            if ((item.notes || item.instructions) && s.showItemNotesOnReceipt) {
              drawTextLine(`    * NOTE: ${(item.notes || item.instructions)}`, fItemSub, 'left', 3);
            }
            y += 4;
          });
        } else {
          // Classic table design
          const colItemW = is80 ? 280 : 180;

          if (isDrawing) {
            ctx.font = fItemTitle.font;
            ctx.fillStyle = '#000000';
            ctx.textAlign = 'left';
            ctx.fillText('ITEM', padding, y + fItemTitle.fontSize);

            ctx.textAlign = 'center';
            ctx.fillText('QTY', padding + colItemW + (is80 ? 45 : 35), y + fItemTitle.fontSize);

            if (is80) {
              ctx.textAlign = 'right';
              ctx.fillText('PRICE', padding + colItemW + 155, y + fItemTitle.fontSize);
            }

            ctx.textAlign = 'right';
            ctx.fillText('TOTAL', canvasWidth - padding, y + fItemTitle.fontSize);
          }
          y += fItemTitle.fontSize + 8;
          drawDivider(false);

          order.items?.forEach((item: any) => {
            const title = (item.titleUrdu || item.nameUrdu) 
              ? `${item.title || item.name || 'Item'} (${item.titleUrdu || item.nameUrdu})` 
              : (item.title || item.name || 'Item');

            const effectiveUnitPrice = item.price + (item.subItems?.reduce((acc: number, si: any) => acc + (si.price || 0), 0) || 0);
            const qtyStr = (item.quantity || 1).toString();
            const priceStr = effectiveUnitPrice.toFixed(0);
            const totalStr = (effectiveUnitPrice * (item.quantity || 1)).toFixed(0);

            ctx.font = fItemTitle.font;
            const isTitleUrdu = hasUrduText(title);
            ctx.direction = isTitleUrdu ? 'rtl' : 'ltr';
            const titleLines = UrduCanvasRenderer.wrapText(ctx, title, colItemW);

            if (isDrawing) {
              ctx.fillStyle = '#000000';
              ctx.textAlign = 'left';
              ctx.font = fItemTitle.font;
              ctx.fillText(titleLines[0] || title, padding, y + fItemTitle.fontSize);

              ctx.font = fItemContent.font;
              ctx.textAlign = 'center';
              ctx.direction = 'ltr';
              ctx.fillText(qtyStr, padding + colItemW + (is80 ? 45 : 35), y + fItemTitle.fontSize);

              if (is80) {
                ctx.textAlign = 'right';
                ctx.fillText(priceStr, padding + colItemW + 155, y + fItemTitle.fontSize);
              }

              ctx.textAlign = 'right';
              ctx.fillText(totalStr, canvasWidth - padding, y + fItemTitle.fontSize);
            }
            y += fItemTitle.fontSize + 8;

            for (let l = 1; l < titleLines.length; l++) {
              if (isDrawing) {
                ctx.font = fItemTitle.font;
                ctx.textAlign = 'left';
                ctx.direction = isTitleUrdu ? 'rtl' : 'ltr';
                ctx.fillText(titleLines[l], padding, y + fItemTitle.fontSize);
              }
              y += fItemTitle.fontSize + 6;
            }

            if (item.selectedVariant) {
              const vLabel = (item.selectedVariant.labelUrdu || item.selectedVariant.nameUrdu) ? `${item.selectedVariant.label} (${item.selectedVariant.labelUrdu || item.selectedVariant.nameUrdu})` : item.selectedVariant.label;
              drawTextLine(`  - SIZE: ${vLabel}`, fItemSub, 'left', 3);
            }
            if (item.selectedFlavor) {
              drawTextLine(`  - FLAVOR: ${item.selectedFlavor.label}`, fItemSub, 'left', 3);
            }
            if (item.category === 'deals' && item.items) {
              item.items
                .filter((sub: any) => sub.selectionType !== 'category' && !sub.isFlavorDynamic)
                .forEach((sub: any) => {
                  drawTextLine(`  + ${sub.productTitle || sub.title} (x${sub.quantity})`, fItemSub, 'left', 3);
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
                drawTextLine(selLabel, fItemSub, 'left', 3);
              });
            }
            if (item.subItems && item.subItems.length > 0) {
              UrduCanvasRenderer.groupSubItems(item.subItems).forEach((group) => {
                const priceAdd = group.item.price > 0 ? ` (+${(group.item.price * group.quantity).toFixed(0)})` : '';
                drawTextLine(`  + ${group.quantity > 1 ? `${group.quantity}x ` : ''}${group.item.title}${priceAdd}`, fItemSub, 'left', 3);
              });
            }
            if ((item.notes || item.instructions) && s.showItemNotesOnReceipt) {
              drawTextLine(`  * NOTE: ${(item.notes || item.instructions)}`, fItemSub, 'left', 3);
            }
            y += 4;
          });
        }

        drawDivider(true);
      }

      // 6. Financial Totals
      if (s.showTotals) {
        drawTwoCols('SUBTOTAL:', (order.subtotal || 0).toFixed(0), fFinancial);
        if (order.discount > 0) {
          drawTwoCols('Discount:', `-${(order.discount || 0).toFixed(0)}`, fFinancial);
        }
        if (order.deliveryFee > 0) {
          drawTwoCols('DELIVERY FEE:', (order.deliveryFee || 0).toFixed(0), fFinancial);
        }
        if (order.packagingCharges > 0) {
          drawTwoCols('PACKAGING:', (order.packagingCharges || 0).toFixed(0), fFinancial);
        }
        if (order.tax > 0) {
          drawTwoCols('TAX:', (order.tax || 0).toFixed(0), fFinancial);
        }
        drawDivider(true);
        drawTwoCols('TOTAL:', (order.total || 0).toFixed(0), fTotal);
        drawDoubleDivider();

        if (s.showLedgerBalance && isLedgerOrder && order.customerLedgerBalance !== undefined) {
          drawTwoCols('Remaining:', order.customerLedgerBalance.toLocaleString(), fFinancial);
        }
      }

      // Customer Note (Delivery Instructions)
      if (order.deliveryInstructions && s.showGeneralNotesOnReceipt) {
        drawDivider(true);
        drawTextLine('CUSTOMER NOTE:', fOrderInfo, 'left', 4);
        drawTextLine(order.deliveryInstructions, fOrderInfo, 'left', 6);
        drawDivider(true);
      }

      // 8. Footer Message
      if (s.showFooter && s.footerMessage) {
        drawTextLine(s.footerMessage, fFooter, 'center', 8);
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
    const padding = options.receiptSettings?.pagePadding !== undefined ? options.receiptSettings.pagePadding : (is80 ? 20 : 12);
    const printableWidth = canvasWidth - (padding * 2);

    const canvas = document.createElement('canvas');
    canvas.width = canvasWidth;
    const ctx = canvas.getContext('2d');
    if (!ctx) return new Uint8Array(0);

    const kotTypo = options.receiptSettings?.typography?.kot || {};

    const fHeader = this.getFontSpec(kotTypo.header, is80 ? 32 : 24, is80, 'black', false, true, 8);
    const fMeta = this.getFontSpec(kotTypo.meta, is80 ? 20 : 16, is80, 'black', false, false, 6);
    const fOrderNo = this.getFontSpec(kotTypo.orderNumber, is80 ? 46 : 34, is80, 'black', false, true, 8);
    const fItemDesc = this.getFontSpec(kotTypo.itemDescription, is80 ? 26 : 20, is80, 'bold', false, false, 6);
    const fItemSub = this.getFontSpec(kotTypo.itemSubContent, is80 ? 20 : 16, is80, 'bold', false, false, 4);
    const fInstructions = this.getFontSpec(kotTypo.instructions, is80 ? 24 : 18, is80, 'black', true, false, 6);

    const showItemNotes = options.receiptSettings?.showItemNotesOnKOT !== false;
    const showGeneralNotes = options.receiptSettings?.showGeneralNotesOnKOT !== false;

    const drawContent = (isDrawing: boolean): number => {
      let y = padding;

      const drawText = (text: string, fontSpec: any, align: 'left' | 'center' | 'right', overrideMargin?: number): void => {
        if (!text) return;
        const textToDraw = fontSpec.isUppercase ? text.toUpperCase() : text;
        ctx.font = fontSpec.font;
        ctx.fillStyle = '#000000';
        ctx.textAlign = align;

        const isUrdu = hasUrduText(textToDraw);
        ctx.direction = isUrdu ? 'rtl' : 'ltr';

        const lines = UrduCanvasRenderer.wrapText(ctx, textToDraw, printableWidth);
        const margin = overrideMargin !== undefined ? overrideMargin : fontSpec.spacing;
        lines.forEach((line) => {
          if (isDrawing) {
            let xPos = padding;
            if (align === 'center') xPos = canvasWidth / 2;
            else if (align === 'right') xPos = canvasWidth - padding;

            ctx.fillText(line, xPos, y + fontSpec.fontSize);
          }
          y += fontSpec.fontSize + margin;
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
      drawText(`${targetRole.toUpperCase()} ORDER`, fHeader, 'center');
      drawDivider();

      // Order Metadata
      const displayOrderNo = (order.orderNumber || order.id?.substring(0, 6) || '000').toString().split('-').pop();
      drawText(`ORDER: #${displayOrderNo}`, fOrderNo, 'left');
      drawText(`TIME : ${new Date().toLocaleTimeString()}`, fMeta, 'left');
      drawText(`TYPE : ${(order.deliveryMethod || 'Walk-in').toUpperCase()}`, fMeta, 'left');
      if (order.tableNumber) {
        drawText(`TABLE: ${order.tableNumber}`, fMeta, 'left');
      }
      drawDivider();

      // Items
      order.items?.forEach((item: any) => {
        const title = (item.titleUrdu || item.nameUrdu)
          ? `${item.title || item.name || 'Item'} (${item.titleUrdu || item.nameUrdu})`
          : (item.title || item.name || 'Item');

        drawText(`${item.quantity || 1}x ${title}`, fItemDesc, 'left');

        if (item.selectedVariant) {
          const vLabel = (item.selectedVariant.labelUrdu || item.selectedVariant.nameUrdu) ? `${item.selectedVariant.label} (${item.selectedVariant.labelUrdu || item.selectedVariant.nameUrdu})` : item.selectedVariant.label;
          drawText(`   > ${vLabel}`, fItemSub, 'left');
        }
        if (item.selectedFlavor) {
          drawText(`   > ${item.selectedFlavor.label}`, fItemSub, 'left');
        }
        if (item.instructions && showItemNotes) {
          drawText(`   * NOTE: ${item.instructions}`, fInstructions, 'left');
        }
        if (item.category === 'deals' && item.items) {
          item.items
            .filter((sub: any) => sub.selectionType !== 'category' && !sub.isFlavorDynamic)
            .forEach((sub: any) => {
              drawText(`   + ${sub.quantity}x ${sub.productTitle || sub.title}`, fItemSub, 'left');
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
            drawText(label, fItemSub, 'left');
          });
        }
        if (item.subItems && item.subItems.length > 0) {
          UrduCanvasRenderer.groupSubItems(item.subItems).forEach((group) => {
            drawText(`   + ${group.quantity}x ${group.item.title}`, fItemSub, 'left');
          });
        }
        y += 6;
      });

      drawDivider();
      if (order.kitchenInstructions && showGeneralNotes) {
        drawText('GENERAL NOTE:', fMeta, 'left', 4);
        drawText(order.kitchenInstructions, fInstructions, 'left');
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
