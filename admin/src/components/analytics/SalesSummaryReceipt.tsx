import { createPortal } from 'react-dom';

interface SalesSummaryReceiptProps {
    summary: any;
    settings: any;
    preview?: boolean;
}

export default function SalesSummaryReceipt({ summary, settings, preview }: SalesSummaryReceiptProps) {
    if (!summary) return null;

    const formattedDateTime = new Date().toLocaleString('en-GB', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
    });

    const receiptContent = (
        <div className={`${!preview ? 'print-only' : ''} receipt-container bg-white text-black font-mono p-4 text-[12px] w-[350px] mx-auto`}>
            {summary.config?.showBranding !== false && (
                <div className="text-center mb-4">
                    <h1 className="text-[18px] font-black uppercase tracking-tight leading-tight m-0">{settings?.restaurantName || 'Restaurant'}</h1>
                    <p className="m-0 text-[13px] font-bold mt-1">DAILY SALES SUMMARY</p>
                    <div className="border-b border-black border-dashed my-2" />
                </div>
            )}

            <div className="space-y-1 mb-3 text-[11px]">
                <div className="flex justify-between">
                    <span>Date/Time:</span>
                    <span>{formattedDateTime}</span>
                </div>
                <div className="flex justify-between">
                    <span>Business Date:</span>
                    <span>{summary.businessDate || 'N/A'}</span>
                </div>
                <div className="flex justify-between">
                    <span>Time Range:</span>
                    <span>{summary.timeRange || 'N/A'}</span>
                </div>
                <div className="border-b border-black border-dashed my-2" />
            </div>

            {summary.config?.showFinancialStats !== false && (
                <div className="space-y-1 mb-3 text-[11px]">
                    <p className="font-black uppercase mb-1">FINANCIAL STATS</p>
                    <div className="flex justify-between">
                        <span>Total Revenue:</span>
                        <span className="font-bold">{summary.revenue}</span>
                    </div>
                    <div className="flex justify-between">
                        <span>Settled (Paid):</span>
                        <span className="font-bold">{summary.paid || '0'}</span>
                    </div>
                    <div className="flex justify-between">
                        <span>Pending (Unpaid):</span>
                        <span className="font-bold text-black">{summary.unpaid || '0'}</span>
                    </div>
                    <div className="flex justify-between">
                        <span>Est. Net Profit:</span>
                        <span className="font-bold">{summary.profit}</span>
                    </div>
                    <div className="flex justify-between">
                        <span>Total Discounts:</span>
                        <span>{summary.discounts}</span>
                    </div>
                    <div className="flex justify-between">
                        <span>Attempted Orders:</span>
                        <span>{summary.orders}</span>
                    </div>
                    <div className="flex justify-between">
                        <span>Avg Order Value:</span>
                        <span>{summary.avgValue}</span>
                    </div>
                    <div className="border-b border-black border-dashed my-2" />
                </div>
            )}

            {summary.config?.showPaymentsBreakdown !== false && summary.paymentBreakdown && (
                <div className="space-y-1 mb-3 text-[11px]">
                    <p className="font-black uppercase mb-1">PAYMENTS BREAKDOWN</p>
                    {summary.paymentBreakdown.map((p: any, idx: number) => (
                        <div key={idx} className="flex justify-between">
                            <span>{p.label}:</span>
                            <span>{Math.round(p.amount).toLocaleString()} ({p.percent.toFixed(1)}%)</span>
                        </div>
                    ))}
                    <div className="border-b border-black border-dashed my-2" />
                </div>
            )}

            {summary.config?.showOrderTypeBreakdown !== false && summary.deliveryBreakdown && (
                <div className="space-y-1 mb-3 text-[11px]">
                    <p className="font-black uppercase mb-1">ORDER TYPE BREAKDOWN</p>
                    {summary.deliveryBreakdown.map((d: any, idx: number) => (
                        <div key={idx} className="flex justify-between">
                            <span>{d.label}:</span>
                            <span>{d.count} ord. / {Math.round(d.revenue).toLocaleString()}</span>
                        </div>
                    ))}
                    <div className="border-b border-black border-dashed my-2" />
                </div>
            )}

            {summary.config?.showCategoryRevenue !== false && summary.categoryStats && (
                <div className="space-y-1 mb-3 text-[11px]">
                    <p className="font-black uppercase mb-1">CATEGORY REVENUE</p>
                    {summary.categoryStats.map((c: any, idx: number) => (
                        <div key={idx} className="flex justify-between">
                            <span>{c.label}:</span>
                            <span>{Math.round(c.revenue).toLocaleString()} ({c.percent.toFixed(1)}%)</span>
                        </div>
                    ))}
                    <div className="border-b border-black border-dashed my-2" />
                </div>
            )}

            {summary.config?.showTopItems !== false && summary.items && summary.items.length > 0 && (
                <div className="space-y-1 mb-3 text-[11px]">
                    <p className="font-black uppercase mb-1">TOP ITEMS SOLD</p>
                    {summary.items.slice(0, 10).map((item: any, idx: number) => (
                        <div key={idx} className="flex flex-col mb-1 border-b border-black/5 pb-1">
                            <div className="flex justify-between">
                                <span className="font-bold">{item.sold}x {item.name}</span>
                                <span>{Math.round(item.revenue).toLocaleString()}</span>
                            </div>
                            {item.variantLabel && (
                                <span className="text-[9px] text-black pl-4">- {item.variantLabel}</span>
                            )}
                        </div>
                    ))}
                    <div className="border-b border-black border-dashed my-2" />
                </div>
            )}

            <div className="text-center text-[10px] font-bold mt-4 mb-2">
                --- END OF REPORT ---
            </div>
        </div>
    );

    if (preview) {
        return receiptContent;
    }

    return createPortal(receiptContent, document.body);
}
