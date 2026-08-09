import { useMenuStore } from '../../store/useMenuStore';
import { hasUrduText, UrduCanvasRenderer } from './UrduCanvasRenderer';

export interface ReceiptOptions {
  width: 58 | 80;
  showQR?: boolean;
  receiptSettings?: any; // The full settings object from ReceiptSettings.tsx
  features?: any;
}

export class ReceiptGenerator {
  // ESC/POS Commands
  private static CMD = {
    RESET: '\x1b\x40',
    CENTER: '\x1b\x61\x01',
    LEFT: '\x1b\x61\x00',
    RIGHT: '\x1b\x61\x02',
    BOLD_ON: '\x1b\x45\x01',
    BOLD_OFF: '\x1b\x45\x00',
    DOUBLE_HEIGHT: '\x1b\x21\x10',
    DOUBLE_WIDTH: '\x1b\x21\x20',
    LARGE_TEXT: '\x1b\x21\x30',
    NORMAL_TEXT: '\x1b\x21\x00',
    CUT: '\x1d\x56\x41\x00',
    QR_CODE: {
      MODEL: '\x1d\x28\x6b\x04\x00\x31\x41\x32\x00',
      SIZE: '\x1d\x28\x6b\x03\x00\x31\x43\x06', // Size 6
      ERROR_CORRECTION: '\x1d\x28\x6b\x03\x00\x31\x45\x30', // Level L
      STORE: (data: string) => {
        const len = data.length + 3;
        const pL = len % 256;
        const pH = Math.floor(len / 256);
        return `\x1d\x28\x6b${String.fromCharCode(pL)}${String.fromCharCode(pH)}\x31\x50\x30${data}`;
      },
      PRINT: '\x1d\x28\x6b\x03\x00\x31\x51\x30',
    }
  };

  private static getWidthChars(width: 58 | 80): number {
    return width === 58 ? 32 : 42;
  }

  private static drawLine(width: 58 | 80, char: string = '-'): string {
    return char.repeat(this.getWidthChars(width)) + '\n';
  }

  private static formatRow(cols: { text: string, width: number, align: 'left' | 'right' }[]): string {
    let row = '';
    cols.forEach((col) => {
      let text = col.text;
      if (text.length > col.width) {
        text = text.substring(0, col.width - 1) + '.';
      }
      
      if (col.align === 'left') {
        row += text.padEnd(col.width);
      } else {
        row += text.padStart(col.width);
      }
    });
    return row + '\n';
  }

  private static formatTwoCols(left: string, right: string, chars: number): string {
    const spaces = chars - left.length - right.length;
    if (spaces <= 0) {
      return left + '\n' + right.padStart(chars) + '\n';
    }
    return left + ' '.repeat(spaces) + right + '\n';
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
   * Generates a professional Customer Receipt aligned with browser print layout
   */
  public static generateOrderReceipt(order: any, settings: any, branding: any, options: ReceiptOptions = { width: 80, showQR: true }): string {
    // Auto-detect Urdu text: If order contains Urdu, switch to high-clarity canvas raster engine
    const orderHasUrdu = hasUrduText(settings?.restaurantName) ||
      hasUrduText(branding?.restaurantName) ||
      order.items?.some((item: any) => 
        hasUrduText(item.titleUrdu) || 
        hasUrduText(item.nameUrdu) || 
        hasUrduText(item.title) || 
        hasUrduText(item.name) || 
        hasUrduText(item.notes) || 
        hasUrduText(item.instructions)
      );

    if (orderHasUrdu && typeof document !== 'undefined') {
      const rasterBytes = UrduCanvasRenderer.renderOrderReceiptToRaster(order, settings, branding, options);
      if (rasterBytes && rasterBytes.length > 0) {
        let binaryStr = '';
        for (let i = 0; i < rasterBytes.length; i++) {
          binaryStr += String.fromCharCode(rasterBytes[i]);
        }
        return binaryStr;
      }
    }

    const chars = this.getWidthChars(options.width);
    let res = this.CMD.RESET;
    
    // Determine order type for specific settings
    const orderType = (order.deliveryMethod || 'default').toLowerCase();
    const typeSettings = options.receiptSettings?.types?.[orderType] || options.receiptSettings?.types?.default;

    // Resolve Branch Info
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

    // Helper to resolve flag with proper fallback hierarchy
    const getFlag = (key: string, defaultValue: boolean = true) => {
      if (typeSettings?.[key] !== undefined) return typeSettings[key];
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
      design: typeSettings?.receiptDesign || options.receiptSettings?.receiptDesign || 'classic',
      footerMessage: typeSettings?.footerMessage || options.receiptSettings?.showFooterMessage || options.receiptSettings?.footerMessage || options.receiptSettings?.common?.footerMessage || 'Thank you! Visit again.'
    };

    const isLedgerOrder = order.paymentMethod === 'ledger' || 
                          order.paymentStatus === 'ledger' || 
                          (order.paymentMethod === 'split' && order.paymentSplits?.ledger > 0);

    // 1. Restaurant Branding - Controlled by showRestaurantInfo
    if (s.showRestaurantInfo) {
      res += this.CMD.CENTER + this.CMD.LARGE_TEXT + this.CMD.BOLD_ON + restaurantInfo.restaurantName.toUpperCase() + '\n';
      res += this.CMD.NORMAL_TEXT + this.CMD.BOLD_OFF;
      if (addressLine) res += addressLine.substring(0, chars) + '\n';
      if (displayPhone) {
        res += (s.design === 'classic' ? 'Tel: ' : '') + displayPhone + '\n';
      }
      res += this.drawLine(options.width, '-');
    }

    // 2. Order Number (Tight Spacing / Centered)
    if (s.showOrderNumber) {
      const displayOrderNo = order.orderNumber || order.id?.substring(0, 6) || '000';
      const lastPart = displayOrderNo.toString().split('-').pop();
      const hasDash = String(displayOrderNo).includes('-');
      const orderNumText = `#${lastPart}${hasDash ? '.' : ''}`;

      if (s.design === 'classic') {
        res += this.CMD.CENTER + this.CMD.LARGE_TEXT + this.CMD.BOLD_ON + orderNumText + '\n';
        res += this.CMD.NORMAL_TEXT + this.CMD.BOLD_OFF;
        res += this.drawLine(options.width, '-');
      } else {
        // Modern design (no lines around, simple spacing)
        res += '\n' + this.CMD.CENTER + this.CMD.LARGE_TEXT + this.CMD.BOLD_ON + orderNumText + '\n';
        res += this.CMD.NORMAL_TEXT + this.CMD.BOLD_OFF + '\n';
      }
    }

    // 3. Order Metadata (Left Aligned / Clean)
    if (s.showOrderInfo) {
      res += this.CMD.LEFT;
      
      const orderDate = order.createdAt ? (order.createdAt.seconds ? new Date(order.createdAt.seconds * 1000) : new Date(order.createdAt)) : new Date();
      const formattedOrderDate = new Intl.DateTimeFormat('en-GB', {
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

      if (s.design === 'modern') {
        if (s.showOrderNumber || !s.showRestaurantInfo) {
          res += this.drawLine(options.width, '-');
        }
        res += this.formatTwoCols('Date & Time:', formattedOrderDate, chars);
        res += this.formatTwoCols('Payment:', paymentMethod, chars);
        if (order.paymentMethod === 'split' && order.paymentSplits) {
          let splitStr = '';
          if (order.paymentSplits.cash > 0) splitStr += `Cash:${order.paymentSplits.cash} `;
          if (order.paymentSplits.card > 0) splitStr += `Card:${order.paymentSplits.card} `;
          if (order.paymentSplits.ledger > 0) splitStr += `Khata:${order.paymentSplits.ledger}`;
          res += this.formatTwoCols('  Split Breakdown:', splitStr.trim(), chars);
        }
        res += this.formatTwoCols('Type:', deliveryMethodStr, chars);
        if (order.deliveryPartnerName) {
          res += this.formatTwoCols('Order Source:', order.deliveryPartnerName.toUpperCase(), chars);
        }
        res += this.formatTwoCols('Receipt No.:', (order.orderNumber || order.id?.substring(0, 6) || '000').toString().split('-').pop()?.padStart(3, '0') || '000', chars);
        if (s.showInvoiceNumber && order.invoiceNumber) {
          res += this.formatTwoCols('Invoice No.:', order.invoiceNumber, chars);
        }
        if (String(order.orderNumber).includes('-')) {
          res += this.formatTwoCols('Local Counter:', String(order.orderNumber).split('-')[0].toUpperCase(), chars);
        }
        if (s.showCashierName) {
          res += this.formatTwoCols('Cashier:', order.processedBy?.name || order.assignedByName || 'Counter', chars);
        }
        if (s.showRiderName && order.riderName) {
          res += this.formatTwoCols('Rider:', order.riderName, chars);
        }
        res += this.drawLine(options.width, '-');
      } else {
        // Classic design metadata
        res += this.formatTwoCols('Date:', formattedOrderDate, chars);
        if (s.showInvoiceNumber && order.invoiceNumber) {
          res += this.formatTwoCols('Invoice No.:', order.invoiceNumber, chars);
        }
        res += this.formatTwoCols('Payment:', paymentMethod, chars);
        if (order.paymentMethod === 'split' && order.paymentSplits) {
          let splitStr = '';
          if (order.paymentSplits.cash > 0) splitStr += `Cash:${order.paymentSplits.cash} `;
          if (order.paymentSplits.card > 0) splitStr += `Card:${order.paymentSplits.card} `;
          if (order.paymentSplits.ledger > 0) splitStr += `Khata:${order.paymentSplits.ledger}`;
          res += this.formatTwoCols('  Splits:', splitStr.trim(), chars);
        }
        res += this.formatTwoCols('Type:', deliveryMethodStr, chars);
        if (order.deliveryPartnerName) {
          res += this.formatTwoCols('Order Source:', order.deliveryPartnerName.toUpperCase(), chars);
        }
        if (String(order.orderNumber).includes('-')) {
          res += this.formatTwoCols('Local Counter:', String(order.orderNumber).split('-')[0].toUpperCase(), chars);
        }
        if (s.showCashierName) {
          res += this.formatTwoCols('Cashier:', order.processedBy?.name || order.assignedByName || 'Counter', chars);
        }
        if (s.showRiderName && order.riderName) {
          res += this.formatTwoCols('Rider:', order.riderName, chars);
        }
        res += this.drawLine(options.width, '-');
      }
    }

    // 4. Customer Details
    if (s.showCustomerDetails) {
      res += this.CMD.LEFT;
      const custName = order.customerName || order.contactInfo?.fullName;
      const custPhone = order.contactInfo?.phone || order.contactInfo?.phoneNumber;
      
      if (custName || custPhone || (order.deliveryMethod === 'delivery' && order.shippingAddress)) {
        if (custName) res += custName + '\n';
        if (custPhone) res += custPhone + '\n';
        if (order.deliveryMethod === 'delivery' && order.shippingAddress) {
            res += order.shippingAddress + '\n';
        }
        res += this.drawLine(options.width, '-');
      }
    }

    // 5. Items
    if (s.showItems) {
      if (s.design === 'modern') {
          order.items?.forEach((item: any) => {
              const title = (item.titleUrdu || item.nameUrdu) ? `${item.title || item.name || 'Item'} (${item.titleUrdu || item.nameUrdu})` : (item.title || item.name || 'Item');
              res += this.CMD.LEFT + title + '\n';
              
              const effectiveUnitPrice = item.price + (item.subItems?.reduce((acc: number, si: any) => acc + (si.price || 0), 0) || 0);
              const qtyText = `${item.quantity || 1}x ${effectiveUnitPrice.toFixed(0)}`;
              const totalText = (effectiveUnitPrice * (item.quantity || 1)).toFixed(0);
              res += this.formatTwoCols('  ' + qtyText, totalText, chars);

              // Customizations
              if (item.selectedVariant) {
                  const vLabel = (item.selectedVariant.labelUrdu || item.selectedVariant.nameUrdu) ? `${item.selectedVariant.label} (${item.selectedVariant.labelUrdu || item.selectedVariant.nameUrdu})` : item.selectedVariant.label;
                  res += `    - ${vLabel}\n`;
              }
              if (item.selectedFlavor) {
                  res += `    - ${item.selectedFlavor.label}\n`;
              }
              // Deal contents
              if (item.category === 'deals' && item.items) {
                  item.items
                      .filter((sub: any) => sub.selectionType !== 'category' && !sub.isFlavorDynamic)
                      .forEach((sub: any) => {
                          res += `    + ${sub.productTitle || sub.title} (x${sub.quantity})\n`;
                      });
              }
              // Dynamic selections
              if (item.selectedSelections && item.selectedSelections.length > 0) {
                  this.groupSubItems(item.selectedSelections).forEach((group) => {
                      const selItem = group.item;
                      const variantText = selItem.selectedVariant?.label || selItem.variantLabel;
                      const flavorText = selItem.selectedFlavor?.label || selItem.flavorLabel;
                      let selLabel = `+ ${selItem.productTitle || selItem.title} (x${group.quantity})`;
                      if (variantText) selLabel += ` - ${variantText}`;
                      if (flavorText) selLabel += ` / ${flavorText}`;
                      res += `    ${selLabel}\n`;
                  });
              }
              // Bundled items
              if (item.subItems && item.subItems.length > 0) {
                  this.groupSubItems(item.subItems).forEach((group) => {
                      const priceAdd = group.item.price > 0 ? ` (+${(group.item.price * group.quantity).toFixed(0)})` : '';
                      res += `    + ${group.quantity > 1 ? `${group.quantity}x ` : ''}${group.item.title}${priceAdd}\n`;
                  });
              }
              // Notes
              if ((item.notes || item.instructions) && options.receiptSettings?.showItemNotesOnReceipt !== false) {
                  res += `    * NOTE: ${(item.notes || item.instructions).toUpperCase()}\n`;
              }
          });
      } else {
          // Classic layout
          if (options.width === 80) {
              res += this.formatRow([
                  { text: 'ITEM', width: 22, align: 'left' },
                  { text: 'QTY', width: 4, align: 'right' },
                  { text: 'PRICE', width: 7, align: 'right' },
                  { text: 'TOTAL', width: 9, align: 'right' }
              ]);
          } else {
              res += this.formatRow([
                  { text: 'ITEM', width: 14, align: 'left' },
                  { text: 'QTY', width: 4, align: 'right' },
                  { text: 'TOTAL', width: 14, align: 'right' }
              ]);
          }
          res += this.drawLine(options.width, '-');
 
          order.items?.forEach((item: any) => {
              const title = (item.titleUrdu || item.nameUrdu) ? `${item.title || item.name || 'Item'} (${item.titleUrdu || item.nameUrdu})` : (item.title || item.name || 'Item');
              const effectiveUnitPrice = item.price + (item.subItems?.reduce((acc: number, si: any) => acc + (si.price || 0), 0) || 0);
              if (options.width === 80) {
                  res += this.formatRow([
                      { text: title, width: 22, align: 'left' },
                      { text: (item.quantity || 1).toString(), width: 4, align: 'right' },
                      { text: effectiveUnitPrice.toFixed(0), width: 7, align: 'right' },
                      { text: (effectiveUnitPrice * (item.quantity || 1)).toFixed(0), width: 9, align: 'right' }
                  ]);
              } else {
                  res += this.formatRow([
                      { text: title, width: 14, align: 'left' },
                      { text: (item.quantity || 1).toString(), width: 4, align: 'right' },
                      { text: (effectiveUnitPrice * (item.quantity || 1)).toFixed(0), width: 14, align: 'right' }
                  ]);
              }
              
              if (item.selectedVariant) {
                  const vLabel = (item.selectedVariant.labelUrdu || item.selectedVariant.nameUrdu) ? `${item.selectedVariant.label} (${item.selectedVariant.labelUrdu || item.selectedVariant.nameUrdu})` : item.selectedVariant.label;
                  res += `  - SIZE: ${vLabel}\n`;
              }
              if (item.selectedFlavor) {
                  res += `  - FLAVOR: ${item.selectedFlavor.label}\n`;
              }
              // Deal contents
              if (item.category === 'deals' && item.items) {
                  item.items
                      .filter((sub: any) => sub.selectionType !== 'category' && !sub.isFlavorDynamic)
                      .forEach((sub: any) => {
                          res += `  + ${sub.productTitle || sub.title} (x${sub.quantity})\n`;
                      });
              }
              // Dynamic selections
              if (item.selectedSelections && item.selectedSelections.length > 0) {
                  this.groupSubItems(item.selectedSelections).forEach((group) => {
                      const selItem = group.item;
                      const variantText = selItem.selectedVariant?.label || selItem.variantLabel;
                      const flavorText = selItem.selectedFlavor?.label || selItem.flavorLabel;
                      let selLabel = `+ ${selItem.productTitle || selItem.title} (x${group.quantity})`;
                      if (variantText) selLabel += ` - ${variantText}`;
                      if (flavorText) selLabel += ` / ${flavorText}`;
                      res += `  ${selLabel}\n`;
                  });
              }
              // Bundled items
              if (item.subItems && item.subItems.length > 0) {
                  this.groupSubItems(item.subItems).forEach((group) => {
                      const priceAdd = group.item.price > 0 ? ` (+${(group.item.price * group.quantity).toFixed(0)})` : '';
                      res += `  + ${group.quantity > 1 ? `${group.quantity}x ` : ''}${group.item.title}${priceAdd}\n`;
                  });
              }
              // Notes
              if ((item.notes || item.instructions) && options.receiptSettings?.showItemNotesOnReceipt !== false) {
                  res += `  * NOTE: ${(item.notes || item.instructions).toUpperCase()}\n`;
              }
          });
      }
      res += this.drawLine(options.width, '-');
    }

    // 6. Totals
    if (s.showTotals) {
      if (s.design === 'modern') {
        res += this.formatTwoCols('Subtotal:', (order.subtotal || 0).toFixed(0), chars);
        if (order.discount > 0) {
            res += this.formatTwoCols('Discount:', `-${(order.discount || 0).toFixed(0)}`, chars);
        }
        if (order.tax > 0) {
            res += this.formatTwoCols('Tax:', (order.tax || 0).toFixed(0), chars);
        }
        if (order.deliveryFee > 0) {
            res += this.formatTwoCols('Delivery Fee:', (order.deliveryFee || 0).toFixed(0), chars);
        }
        if (order.packagingCharges > 0) {
            res += this.formatTwoCols('Service Charge:', (order.packagingCharges || 0).toFixed(0), chars);
        }
        res += this.drawLine(options.width, '-');
        res += this.CMD.DOUBLE_HEIGHT + this.CMD.BOLD_ON;
        res += this.formatTwoCols('Total:', (order.total || 0).toFixed(0), chars);
      } else {
        res += this.formatTwoCols('SUBTOTAL:', (order.subtotal || 0).toFixed(0), chars);
        if (order.discount > 0) {
            res += this.formatTwoCols('Discount:', `-${(order.discount || 0).toFixed(0)}`, chars);
        }
        if (order.deliveryFee > 0) {
            res += this.formatTwoCols('DELIVERY FEE:', (order.deliveryFee || 0).toFixed(0), chars);
        }
        if (order.packagingCharges > 0) {
            res += this.formatTwoCols('PACKAGING:', (order.packagingCharges || 0).toFixed(0), chars);
        }
        if (order.tax > 0) {
            res += this.formatTwoCols('TAX:', (order.tax || 0).toFixed(0), chars);
        }
        res += this.drawLine(options.width, '-');
        res += this.CMD.DOUBLE_HEIGHT + this.CMD.BOLD_ON;
        res += this.formatTwoCols('TOTAL:', (order.total || 0).toFixed(0), chars);
      }
      res += this.CMD.NORMAL_TEXT + this.CMD.BOLD_OFF;
      if (s.showLedgerBalance && isLedgerOrder && order.customerLedgerBalance !== undefined) {
        res += this.formatTwoCols('Remaining:', order.customerLedgerBalance.toLocaleString(), chars);
      }
      res += this.drawLine(options.width, '=');
    }

    // Customer Note (Delivery Instructions)
    if (order.deliveryInstructions && options.receiptSettings?.showGeneralNotesOnReceipt !== false) {
      res += '\n' + this.drawLine(options.width, '*');
      res += this.CMD.BOLD_ON;
      res += 'CUSTOMER NOTE:\n';
      res += order.deliveryInstructions.toUpperCase() + '\n';
      res += this.CMD.BOLD_OFF;
      res += this.drawLine(options.width, '*');
    }

    // 7. QR Code for tracking / payment
    if (s.showQRCode && order.id) {
        res += '\n' + this.CMD.CENTER;
        res += this.CMD.QR_CODE.MODEL;
        res += this.CMD.QR_CODE.SIZE;
        res += this.CMD.QR_CODE.ERROR_CORRECTION;

        let qrData = order.id;
        let qrLabel = 'Scan to track order';

        if (options.features?.receiptQrPayment) {
            const upiId = 'merchant@upi';
            const restaurantName = encodeURIComponent(branding?.restaurantName || 'TechDine');
            const totalAmount = order.total || 0;
            const transactionNote = encodeURIComponent(`Order #${order.orderNumber || order.id.slice(-6).toUpperCase()}`);
            qrData = `upi://pay?pa=${upiId}&pn=${restaurantName}&am=${totalAmount}&tn=${transactionNote}`;
            qrLabel = `Scan to Pay: Rs. ${totalAmount}`;
        }

        res += this.CMD.QR_CODE.STORE(qrData);
        res += this.CMD.QR_CODE.PRINT;
        res += `\n${qrLabel}\n`;
    }

    // 8. Footer
    if (s.showFooter) {
      res += '\n' + this.CMD.CENTER;
      res += s.footerMessage + '\n';
    }

    res += '\n\n\n\n';
    res += this.CMD.CUT;

    return res;
  }

  /**
   * Generates a Kitchen Order Ticket (KOT)
   * @param targetRole - The role of the printer requesting the KOT
   * @param categoryMappings - Map of categories to printer roles
   */
  public static generateKOT(
    order: any, 
    options: ReceiptOptions = { width: 80 }, 
    targetRole: string = 'kitchen',
    categoryMappings: Record<string, string> = {}
  ): string {
    const kotHasUrdu = order.items?.some((item: any) => 
      hasUrduText(item.titleUrdu) || 
      hasUrduText(item.nameUrdu) || 
      hasUrduText(item.title) || 
      hasUrduText(item.name) || 
      hasUrduText(item.instructions)
    ) || hasUrduText(order.kitchenInstructions);

    if (kotHasUrdu && typeof document !== 'undefined') {
      const rasterBytes = UrduCanvasRenderer.renderKOTToRaster(order, targetRole, options);
      if (rasterBytes && rasterBytes.length > 0) {
        let binaryStr = '';
        for (let i = 0; i < rasterBytes.length; i++) {
          binaryStr += String.fromCharCode(rasterBytes[i]);
        }
        return binaryStr;
      }
    }

    const kotPrintMode = options.receiptSettings?.kotPrintMode || 'consolidated';
    
    // Helper to generate item keys consistently
    const getItemKey = (item: any) => {
        return `${item.id}-${item.selectedVariant?.id || item.selectedVariant?.label || ''}-${item.selectedFlavor?.id || item.selectedFlavor?.label || ''}`;
    };

    const editHistory = order.editHistory || [];
    const currentItems = order.items || [];

    let rawKOTItems: any[] = [];

    // If it's a new order (no edit history, or only 1 history entry which is the original placement)
    if (editHistory.length <= 1) {
        rawKOTItems = currentItems.map((item: any) => ({
            ...item,
            changeType: 'added' as const,
            diffQty: item.quantity,
            displayQty: item.quantity,
        }));
    } else {
        const currentEdit = editHistory[editHistory.length - 1];
        const prevEdit = editHistory[editHistory.length - 2];

        const currentEditItems = currentEdit?.items || currentItems;
        const prevEditItems = prevEdit?.items || [];

        const prevItemsMap = new Map<string, any>();
        prevEditItems.forEach((item: any) => {
            prevItemsMap.set(getItemKey(item), item);
        });

        const printedItems: any[] = [];
        const processedKeys = new Set<string>();

        currentEditItems.forEach((item: any) => {
            const key = getItemKey(item);
            processedKeys.add(key);

            const prevItem = prevItemsMap.get(key);
            if (prevItem) {
                const diff = item.quantity - prevItem.quantity;
                if (diff > 0) {
                    printedItems.push({
                        ...item,
                        changeType: 'increased' as const,
                        diffQty: diff,
                        displayQty: item.quantity,
                    });
                } else if (diff < 0) {
                    printedItems.push({
                        ...item,
                        changeType: 'decreased' as const,
                        diffQty: diff,
                        displayQty: item.quantity,
                    });
                } else {
                    printedItems.push({
                        ...item,
                        changeType: 'unchanged' as const,
                        diffQty: 0,
                        displayQty: item.quantity,
                    });
                }
            } else {
                printedItems.push({
                    ...item,
                    changeType: 'added' as const,
                    diffQty: item.quantity,
                    displayQty: item.quantity,
                });
            }
        });

        prevEditItems.forEach((prevItem: any) => {
            const key = getItemKey(prevItem);
            if (!processedKeys.has(key)) {
                printedItems.push({
                    ...prevItem,
                    changeType: 'deleted' as const,
                    diffQty: -prevItem.quantity,
                    displayQty: 0,
                });
            }
        });

        if (kotPrintMode === 'incremental') {
            rawKOTItems = printedItems.filter(item => item.changeType !== 'unchanged');
        } else {
            rawKOTItems = printedItems;
        }
    }

    // Filter items based on role
    const filteredItems = rawKOTItems.filter((item: any) => {
        const itemCategory = (item.category || item.categoryName || 'General').toLowerCase();
        
        // Find mapped role for this category
        let mappedRole = 'kitchen'; // Default
        
        // Check exact match in mappings
        if (categoryMappings[item.category]) {
            mappedRole = categoryMappings[item.category];
        } else if (categoryMappings[itemCategory]) {
            mappedRole = categoryMappings[itemCategory];
        } else {
            // Fallback to legacy "drink" detection if no mapping exists
            const isDrink = itemCategory.includes('drink') || 
                            itemCategory.includes('beverage') || 
                            itemCategory.includes('juice') || 
                            itemCategory.includes('shake') || 
                            item.isDrink;
            if (isDrink) mappedRole = 'bar';
        }
        
        return mappedRole === targetRole;
    });

    if (filteredItems.length === 0) return '';

    let res = this.CMD.RESET;

    // Header
    res += this.CMD.CENTER + this.CMD.DOUBLE_HEIGHT + this.CMD.BOLD_ON;
    res += (targetRole.toUpperCase() + ' ORDER') + '\n';
    res += this.CMD.NORMAL_TEXT + this.CMD.BOLD_OFF;
    res += this.drawLine(options.width, '=');

    // Order Info
    res += this.CMD.LEFT + this.CMD.DOUBLE_HEIGHT + this.CMD.BOLD_ON;
    res += `ORDER: #${order.orderNumber || order.id?.substring(0, 6)}\n`;
    res += this.CMD.NORMAL_TEXT;
    res += `TIME : ${new Date().toLocaleTimeString()}\n`;
    res += `TYPE : ${(order.deliveryMethod || 'Walk-in').toUpperCase()}\n`;
    if (order.tableNumber) res += `TABLE: ${order.tableNumber}\n`;
    res += this.drawLine(options.width);

    // Items (Big and Clear)
    res += this.CMD.BOLD_ON + this.CMD.DOUBLE_HEIGHT;
    filteredItems.forEach((item: any) => {
      const isAdded = item.changeType === 'added';
      const isDeleted = item.changeType === 'deleted';
      const isIncreased = item.changeType === 'increased';
      const isDecreased = item.changeType === 'decreased';

      let qtyStr = '';
      if (kotPrintMode === 'incremental') {
        if (isAdded) qtyStr = `+${item.diffQty}`;
        else if (isIncreased) qtyStr = `+${item.diffQty}`;
        else if (isDecreased) qtyStr = `${item.diffQty}`;
        else if (isDeleted) qtyStr = `${item.diffQty}`;
      } else {
        qtyStr = `${item.displayQty}`;
      }

      let titleSuffix = '';
      if (editHistory.length > 1) {
        if (isAdded) titleSuffix = ' (ADDED)';
        else if (isDeleted) titleSuffix = ' (DELETED)';
        else if (isIncreased) titleSuffix = ` (+${item.diffQty})`;
        else if (isDecreased) titleSuffix = ` (${item.diffQty})`;
      }

      const itemTitleText = (item.titleUrdu || item.nameUrdu) ? `${item.title || item.name}${titleSuffix} (${item.titleUrdu || item.nameUrdu})` : `${item.title || item.name}${titleSuffix}`;
      res += `${qtyStr}x ${itemTitleText}\n`;
      
      if (item.selectedVariant || item.selectedFlavor || (item.instructions && options.receiptSettings?.showItemNotesOnKOT !== false)) {
        res += this.CMD.NORMAL_TEXT + this.CMD.BOLD_ON;
        if (item.selectedVariant) {
            const vLabel = (item.selectedVariant.labelUrdu || item.selectedVariant.nameUrdu) ? `${item.selectedVariant.label} (${item.selectedVariant.labelUrdu || item.selectedVariant.nameUrdu})` : item.selectedVariant.label;
            res += `   > ${vLabel}\n`;
        }
        if (item.selectedFlavor) res += `   > ${item.selectedFlavor.label}\n`;
        if (item.instructions && options.receiptSettings?.showItemNotesOnKOT !== false) res += `   * NOTE: ${item.instructions}\n`;
        res += this.CMD.DOUBLE_HEIGHT;
      }

      // Deal contents
      if (item.category === 'deals') {
          res += this.CMD.NORMAL_TEXT + this.CMD.BOLD_ON;
          if (item.items) {
              item.items
                  .filter((sub: any) => sub.selectionType !== 'category' && !sub.isFlavorDynamic)
                  .forEach((sub: any) => {
                      res += `   + ${sub.quantity}x ${sub.productTitle || sub.title}\n`;
                  });
          }
          if (item.selectedSelections && item.selectedSelections.length > 0) {
              this.groupSubItems(item.selectedSelections).forEach((group) => {
                  const selItem = group.item;
                  const variantText = selItem.selectedVariant?.label || selItem.variantLabel;
                  const flavorText = selItem.selectedFlavor?.label || selItem.flavorLabel;
                  let label = `   + ${group.quantity}x ${selItem.productTitle || selItem.title}`;
                  if (variantText) label += ` - ${variantText}`;
                  if (flavorText) label += ` / ${flavorText}`;
                  res += `${label}\n`;
              });
          }
          res += this.CMD.DOUBLE_HEIGHT;
      }

      // Bundled items
      if (item.subItems && item.subItems.length > 0) {
          res += this.CMD.NORMAL_TEXT + this.CMD.BOLD_ON;
          this.groupSubItems(item.subItems).forEach((group) => {
              res += `   + ${group.quantity}x ${group.item.title}\n`;
          });
          res += this.CMD.DOUBLE_HEIGHT;
      }
      res += '\n';
    });
    res += this.CMD.NORMAL_TEXT + this.CMD.BOLD_OFF;

    res += this.drawLine(options.width);
    if (order.kitchenInstructions && options.receiptSettings?.showGeneralNotesOnKOT !== false) {
        res += 'GENERAL NOTE:\n';
        res += order.kitchenInstructions + '\n';
    }
    res += '\n\n\n\n';
    res += this.CMD.CUT;

    return res;
  }

  /**
   * Generates raw ESC/POS sales summary receipt (Z-Report)
   */
  public static generateSalesSummary(summary: any, settings: any, branding: any, options: ReceiptOptions = { width: 80 }): string {
    const chars = this.getWidthChars(options.width);
    let res = this.CMD.RESET;
    const config = summary.config || {
      showBranding: true,
      showFinancialStats: true,
      showPaymentsBreakdown: true,
      showOrderTypeBreakdown: true,
      showCategoryRevenue: true,
      showTopItems: true,
    };

    // Header
    if (config.showBranding !== false) {
      res += this.CMD.CENTER + this.CMD.LARGE_TEXT + this.CMD.BOLD_ON + (settings?.restaurantName || branding?.restaurantName || 'RESTAURANT').toUpperCase() + '\n';
      res += this.CMD.NORMAL_TEXT + this.CMD.BOLD_OFF;
      res += 'DAILY SALES SUMMARY\n';
      res += this.drawLine(options.width, '-');
    }
    
    // Metadata - Always printed for identification
    res += this.CMD.LEFT;
    res += this.formatTwoCols('Date/Time:', new Date().toLocaleString(), chars);
    res += this.formatTwoCols('Business Date:', summary.businessDate || 'N/A', chars);
    res += this.formatTwoCols('Time Range:', summary.timeRange || 'N/A', chars);
    res += this.drawLine(options.width, '-');
    
    // Statistics
    if (config.showFinancialStats !== false) {
      res += this.CMD.BOLD_ON + 'FINANCIAL STATS\n' + this.CMD.BOLD_OFF;
      res += this.formatTwoCols('Total Revenue:', `${summary.revenue}`, chars);
      res += this.formatTwoCols('Settled (Paid):', `${summary.paid || '0'}`, chars);
      res += this.formatTwoCols('Pending (Unpaid):', `${summary.unpaid || '0'}`, chars);
      res += this.formatTwoCols('Est. Net Profit:', `${summary.profit}`, chars);
      res += this.formatTwoCols('Total Discounts:', `${summary.discounts}`, chars);
      res += this.formatTwoCols('Attempted Orders:', summary.orders?.toString(), chars);
      res += this.formatTwoCols('Avg Order Value:', `${summary.avgValue}`, chars);
      res += this.drawLine(options.width, '-');
    }
    
    // Payments Breakdown
    if (config.showPaymentsBreakdown !== false && summary.paymentBreakdown) {
      res += this.CMD.BOLD_ON + 'PAYMENTS BREAKDOWN\n' + this.CMD.BOLD_OFF;
      summary.paymentBreakdown.forEach((p: any) => {
        res += this.formatTwoCols(`${p.label}:`, `${Math.round(p.amount)} (${p.percent.toFixed(1)}%)`, chars);
      });
      res += this.drawLine(options.width, '-');
    }
    
    // Order Type Breakdown
    if (config.showOrderTypeBreakdown !== false && summary.deliveryBreakdown) {
      res += this.CMD.BOLD_ON + 'ORDER TYPE BREAKDOWN\n' + this.CMD.BOLD_OFF;
      summary.deliveryBreakdown.forEach((d: any) => {
        res += this.formatTwoCols(`${d.label}:`, `${d.count} ord. / ${Math.round(d.revenue)}`, chars);
      });
      res += this.drawLine(options.width, '-');
    }
    
    // Category Breakdown
    if (config.showCategoryRevenue !== false && summary.categoryStats) {
      res += this.CMD.BOLD_ON + 'CATEGORY REVENUE\n' + this.CMD.BOLD_OFF;
      summary.categoryStats.forEach((c: any) => {
        res += this.formatTwoCols(`${c.label}:`, `${Math.round(c.revenue)} (${c.percent.toFixed(1)}%)`, chars);
      });
      res += this.drawLine(options.width, '-');
    }
    
    // Top Items Breakdown
    if (config.showTopItems !== false && summary.items && summary.items.length > 0) {
      res += this.CMD.BOLD_ON + 'TOP ITEMS SOLD\n' + this.CMD.BOLD_OFF;
      // Show top 10 items
      summary.items.slice(0, 10).forEach((item: any) => {
        const qtyName = `${item.sold}x ${item.name}`;
        res += this.formatTwoCols(qtyName.substring(0, chars - 12), `${Math.round(item.revenue)}`, chars);
        if (item.variantLabel) {
          res += `  - ${item.variantLabel}\n`;
        }
      });
      res += this.drawLine(options.width, '-');
    }
    
    res += '\n' + this.CMD.CENTER + '--- END OF REPORT ---\n\n\n\n';
    res += this.CMD.CUT;
    
    return res;
  }
}
