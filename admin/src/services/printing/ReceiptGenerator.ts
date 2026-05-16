export interface ReceiptOptions {
  width: 58 | 80;
  showQR?: boolean;
  receiptSettings?: any; // The full settings object from ReceiptSettings.tsx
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
    CUT: '\x1d\x56\x41',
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
    return width === 58 ? 32 : 48;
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

  /**
   * Generates a professional Customer Receipt
   */
  public static generateOrderReceipt(order: any, settings: any, branding: any, options: ReceiptOptions = { width: 80, showQR: true }): string {
    const chars = this.getWidthChars(options.width);
    let res = this.CMD.RESET;
    
    // Determine order type for specific settings
    const orderType = (order.deliveryMethod || 'default').toLowerCase();
    const typeSettings = options.receiptSettings?.types?.[orderType] || options.receiptSettings?.types?.default;

    const restaurantName = settings?.restaurantName || branding?.restaurantName || 'Hafizsons';
    const address = settings?.address || '';
    const phone = settings?.phone || '';

    // Header / Branding
    if (typeSettings?.showRestaurantInfo !== false) {
      res += this.CMD.CENTER + this.CMD.LARGE_TEXT + this.CMD.BOLD_ON + restaurantName.toUpperCase() + '\n';
      res += this.CMD.NORMAL_TEXT + this.CMD.BOLD_OFF;
      if (address) res += address.substring(0, chars) + '\n';
      if (phone) res += 'Tel: ' + phone + '\n';
      res += this.drawLine(options.width, '=');
    }

    // Order Info
    if (typeSettings?.showOrderNumber !== false || typeSettings?.showOrderInfo !== false) {
      res += this.CMD.LEFT;
      if (typeSettings?.showOrderNumber !== false) {
        res += `ORDER  : #${order.orderNumber || order.id?.substring(0, 6)}\n`;
      }
      if (typeSettings?.showOrderInfo !== false) {
        res += `DATE   : ${new Date().toLocaleString()}\n`;
        res += `TYPE   : ${(order.deliveryMethod || 'Walk-in').toUpperCase()}\n`;
        if (order.tableNumber) res += `TABLE  : ${order.tableNumber}\n`;
      }
      
      if (typeSettings?.showCustomerDetails !== false) {
        if (order.customerName || order.contactInfo?.fullName) res += `CUST   : ${order.customerName || order.contactInfo?.fullName}\n`;
        if (order.contactInfo?.phone) res += `PHONE  : ${order.contactInfo.phone}\n`;
      }
      res += this.drawLine(options.width);
    }

    // Table Header
    if (typeSettings?.showItems !== false) {
      if (options.width === 80) {
          res += this.formatRow([
              { text: 'ITEM', width: 24, align: 'left' },
              { text: 'QTY', width: 6, align: 'right' },
              { text: 'PRICE', width: 8, align: 'right' },
              { text: 'TOTAL', width: 10, align: 'right' }
          ]);
      } else {
          res += this.formatRow([
              { text: 'ITEM', width: 14, align: 'left' },
              { text: 'QTY', width: 4, align: 'right' },
              { text: 'TOTAL', width: 14, align: 'right' }
          ]);
      }
      res += this.drawLine(options.width);

      // Items
      order.items?.forEach((item: any) => {
        const title = item.title || item.name || 'Item';
        if (options.width === 80) {
            res += this.formatRow([
                { text: title, width: 24, align: 'left' },
                { text: (item.quantity || 1).toString(), width: 6, align: 'right' },
                { text: (item.price || 0).toFixed(0), width: 8, align: 'right' },
                { text: ((item.price || 0) * (item.quantity || 1)).toFixed(0), width: 10, align: 'right' }
            ]);
        } else {
            res += this.formatRow([
                { text: title, width: 14, align: 'left' },
                { text: (item.quantity || 1).toString(), width: 4, align: 'right' },
                { text: ((item.price || 0) * (item.quantity || 1)).toFixed(0), width: 14, align: 'right' }
            ]);
        }
        
        if (item.selectedVariant) {
          res += `  - ${item.selectedVariant.label}\n`;
        }
      });
      res += this.drawLine(options.width);
    }

    // Totals
    if (typeSettings?.showTotals !== false) {
      res += this.CMD.BOLD_ON;
      res += this.formatRow([
          { text: 'SUBTOTAL', width: options.width === 80 ? 38 : 18, align: 'left' },
          { text: (order.subtotal || 0).toFixed(0), width: options.width === 80 ? 10 : 14, align: 'right' }
      ]);
      if (order.tax > 0) {
          res += this.formatRow([
              { text: 'TAX', width: options.width === 80 ? 38 : 18, align: 'left' },
              { text: (order.tax || 0).toFixed(0), width: options.width === 80 ? 10 : 14, align: 'right' }
          ]);
      }
      if (order.discount > 0) {
          res += this.formatRow([
              { text: 'DISCOUNT', width: options.width === 80 ? 38 : 18, align: 'left' },
              { text: `-${(order.discount || 0).toFixed(0)}`, width: options.width === 80 ? 10 : 14, align: 'right' }
          ]);
      }
      res += this.CMD.DOUBLE_HEIGHT;
      res += this.formatRow([
          { text: 'TOTAL', width: options.width === 80 ? 38 : 18, align: 'left' },
          { text: (order.total || 0).toFixed(0), width: options.width === 80 ? 10 : 14, align: 'right' }
      ]);
      res += this.CMD.NORMAL_TEXT + this.CMD.BOLD_OFF;
      res += this.drawLine(options.width, '=');
    }

    // QR Code for tracking
    const showQR = typeSettings?.showQRCode !== false && options.showQR !== false;
    if (showQR && order.id) {
        res += '\n' + this.CMD.CENTER;
        res += this.CMD.QR_CODE.MODEL;
        res += this.CMD.QR_CODE.SIZE;
        res += this.CMD.QR_CODE.ERROR_CORRECTION;
        res += this.CMD.QR_CODE.STORE(order.id);
        res += this.CMD.QR_CODE.PRINT;
        res += '\nScan to track order\n';
    }

    // Footer
    if (typeSettings?.showFooter !== false) {
      res += '\n' + this.CMD.CENTER;
      const footerMsg = typeSettings?.footerMessage || options.receiptSettings?.common?.footerMessage || 'Thank you for your visit!';
      res += footerMsg + '\n';
      res += 'Software by Hafizsons\n';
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
    // Filter items based on role
    const filteredItems = order.items?.filter((item: any) => {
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
    }) || [];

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
      res += `${item.quantity}x ${item.title || item.name}\n`;
      
      if (item.selectedVariant || item.selectedFlavor || item.instructions) {
        res += this.CMD.NORMAL_TEXT + this.CMD.BOLD_ON;
        if (item.selectedVariant) res += `   > ${item.selectedVariant.label}\n`;
        if (item.selectedFlavor) res += `   > ${item.selectedFlavor.label}\n`;
        if (item.instructions) res += `   * NOTE: ${item.instructions}\n`;
        res += this.CMD.DOUBLE_HEIGHT;
      }
      res += '\n';
    });
    res += this.CMD.NORMAL_TEXT + this.CMD.BOLD_OFF;

    res += this.drawLine(options.width);
    if (order.kitchenInstructions) {
        res += 'GENERAL NOTE:\n';
        res += order.kitchenInstructions + '\n';
    }
    res += '\n\n\n\n';
    res += this.CMD.CUT;

    return res;
  }
}
