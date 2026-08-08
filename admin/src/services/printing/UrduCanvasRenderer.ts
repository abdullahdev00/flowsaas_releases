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

        // Luminance threshold for black/white
        const isBlack = alpha > 128 && (r * 0.299 + g * 0.587 + b * 0.114) < 160;

        if (isBlack) {
          const byteIndex = y * bytesPerLine + Math.floor(x / 8);
          const bitIndex = 7 - (x % 8);
          imageBytes[byteIndex] |= (1 << bitIndex);
        }
      }
    }

    // ESC/POS GS v 0 Command Header
    // GS v 0 m xL xH yL yH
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

  /**
   * Renders an order receipt to an offscreen Canvas and outputs ESC/POS Raster byte array
   */
  public static renderOrderReceiptToRaster(
    order: any,
    settings: any,
    branding: any,
    options: CanvasReceiptOptions = { width: 80 }
  ): Uint8Array {
    if (typeof document === 'undefined') return new Uint8Array(0);

    const canvasWidth = options.width === 58 ? 384 : 576; // Standard 80mm = 576px, 58mm = 384px
    const padding = 16;

    // Initial temporary canvas to calculate height
    const canvas = document.createElement('canvas');
    canvas.width = canvasWidth;
    const ctx = canvas.getContext('2d');
    if (!ctx) return new Uint8Array(0);

    let currentY = padding;
    const fontTitle = 'bold 26px "Segoe UI", Arial, sans-serif';
    const fontBody = '18px "Segoe UI", Arial, sans-serif';
    const fontBold = 'bold 18px "Segoe UI", Arial, sans-serif';

    // Helper draw functions
    const drawCenterText = (text: string, font: string, y: number): number => {
      ctx.font = font;
      ctx.fillStyle = '#000000';
      ctx.textAlign = 'center';
      ctx.direction = hasUrduText(text) ? 'rtl' : 'ltr';
      ctx.fillText(text, canvasWidth / 2, y);
      return y + parseInt(font.match(/\d+/)?.[0] || '18') + 8;
    };

    const drawTwoCols = (left: string, right: string, font: string, y: number): number => {
      ctx.font = font;
      ctx.fillStyle = '#000000';

      ctx.textAlign = 'left';
      ctx.direction = hasUrduText(left) ? 'rtl' : 'ltr';
      ctx.fillText(left, padding, y);

      ctx.textAlign = 'right';
      ctx.direction = 'ltr';
      ctx.fillText(right, canvasWidth - padding, y);

      return y + parseInt(font.match(/\d+/)?.[0] || '18') + 8;
    };

    const drawLine = (y: number): number => {
      ctx.beginPath();
      ctx.setLineDash([4, 4]);
      ctx.moveTo(padding, y);
      ctx.lineTo(canvasWidth - padding, y);
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.setLineDash([]);
      return y + 12;
    };

    // Calculate height pass
    const restaurantName = (settings?.restaurantName || branding?.restaurantName || 'Restaurant').toUpperCase();
    const orderNo = `#${(order.orderNumber || order.id?.substring(0, 6) || '000').toString().split('-').pop()}`;

    // Pass 1: Height calculation
    currentY += 30; // Name
    currentY += 24; // Order No
    currentY += 20; // Divider
    currentY += (order.items?.length || 0) * 45; // Items
    currentY += 120; // Totals & Footer
    const totalHeight = Math.max(300, currentY + padding * 2);

    // Set real height
    canvas.height = totalHeight;

    // Fill white background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvasWidth, totalHeight);

    // Pass 2: Actual Drawing
    currentY = padding + 20;

    // 1. Restaurant Header
    currentY = drawCenterText(restaurantName, fontTitle, currentY);

    // 2. Order Number
    currentY = drawCenterText(orderNo, fontTitle, currentY);
    currentY = drawLine(currentY);

    // 3. Metadata
    const orderDate = order.createdAt ? (order.createdAt.seconds ? new Date(order.createdAt.seconds * 1000) : new Date(order.createdAt)) : new Date();
    const formattedDate = orderDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' ' + orderDate.toLocaleDateString();

    currentY = drawTwoCols('Date/Time:', formattedDate, fontBody, currentY);
    currentY = drawTwoCols('Type:', (order.deliveryMethod || 'Pickup').toUpperCase(), fontBody, currentY);
    currentY = drawLine(currentY);

    // 4. Items
    order.items?.forEach((item: any) => {
      const title = (item.titleUrdu || item.nameUrdu) 
        ? `${item.title || item.name} (${item.titleUrdu || item.nameUrdu})` 
        : (item.title || item.name || 'Item');

      const qty = `${item.quantity || 1}x ${item.price || 0}`;
      const total = `${(item.price || 0) * (item.quantity || 1)}`;

      ctx.font = fontBold;
      ctx.fillStyle = '#000000';
      ctx.textAlign = 'left';
      ctx.direction = hasUrduText(title) ? 'rtl' : 'ltr';
      ctx.fillText(title, padding, currentY);
      currentY += 22;

      currentY = drawTwoCols(`  ${qty}`, total, fontBody, currentY);
    });

    currentY = drawLine(currentY);

    // 5. Totals
    currentY = drawTwoCols('Subtotal:', `${order.subtotal || 0}`, fontBody, currentY);
    currentY = drawTwoCols('Total:', `${order.total || 0}`, fontTitle, currentY);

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

    const canvasWidth = options.width === 58 ? 384 : 576;
    const padding = 16;

    const canvas = document.createElement('canvas');
    canvas.width = canvasWidth;
    const ctx = canvas.getContext('2d');
    if (!ctx) return new Uint8Array(0);

    let currentY = padding;
    const fontHeader = 'bold 24px "Segoe UI", Arial, sans-serif';
    const fontTitle = 'bold 26px "Segoe UI", Arial, sans-serif';
    const fontBody = 'bold 20px "Segoe UI", Arial, sans-serif';

    const drawCenterText = (text: string, font: string, y: number): number => {
      ctx.font = font;
      ctx.fillStyle = '#000000';
      ctx.textAlign = 'center';
      ctx.direction = hasUrduText(text) ? 'rtl' : 'ltr';
      ctx.fillText(text, canvasWidth / 2, y);
      return y + parseInt(font.match(/\d+/)?.[0] || '20') + 8;
    };

    const drawLine = (y: number): number => {
      ctx.beginPath();
      ctx.setLineDash([4, 4]);
      ctx.moveTo(padding, y);
      ctx.lineTo(canvasWidth - padding, y);
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);
      return y + 12;
    };

    // Calculate height
    currentY += 35; // Header
    currentY += 30; // Order #
    currentY += 25; // Table/Type
    currentY += (order.items?.length || 0) * 45; // Items
    const totalHeight = Math.max(250, currentY + padding * 2);

    canvas.height = totalHeight;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvasWidth, totalHeight);

    currentY = padding + 20;

    // Header
    currentY = drawCenterText(`${targetRole.toUpperCase()} ORDER`, fontHeader, currentY);
    currentY = drawLine(currentY);

    // Metadata
    const orderNo = `#${order.orderNumber || order.id?.substring(0, 6) || '000'}`;
    currentY = drawCenterText(`ORDER: ${orderNo}`, fontTitle, currentY);

    ctx.font = fontBody;
    ctx.textAlign = 'left';
    ctx.fillText(`TYPE : ${(order.deliveryMethod || 'Walk-in').toUpperCase()}`, padding, currentY);
    currentY += 26;
    if (order.tableNumber) {
      ctx.fillText(`TABLE: ${order.tableNumber}`, padding, currentY);
      currentY += 26;
    }
    currentY = drawLine(currentY);

    // Items
    order.items?.forEach((item: any) => {
      const title = (item.titleUrdu || item.nameUrdu)
        ? `${item.title || item.name} (${item.titleUrdu || item.nameUrdu})`
        : (item.title || item.name || 'Item');

      ctx.font = fontTitle;
      ctx.fillStyle = '#000000';
      ctx.textAlign = 'left';
      ctx.direction = hasUrduText(title) ? 'rtl' : 'ltr';
      ctx.fillText(`${item.quantity || 1}x ${title}`, padding, currentY);
      currentY += 32;

      if (item.instructions) {
        ctx.font = 'italic 16px "Segoe UI", Arial, sans-serif';
        ctx.direction = hasUrduText(item.instructions) ? 'rtl' : 'ltr';
        ctx.fillText(`   * NOTE: ${item.instructions}`, padding, currentY);
        currentY += 22;
      }
    });

    return this.canvasToEscPosRaster(canvas);
  }
}
