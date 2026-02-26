import { TrendingUp, FileBarChart } from 'lucide-react';
import { ReportLine, AssetRow } from './FinanceHelperComponents';

interface ReportsViewProps {
    pnlData: any;
    filterMode: 'single' | 'range';
    dateRange: { start: string, end: string };
    businessDate: string;
    accountsPayable: number;
    accountsReceivable: number;
    inventoryValue: number;
    staffWallets: number;
    formatValue: (val: number) => string;
}

export default function ReportsView({
    pnlData,
    filterMode,
    dateRange,
    businessDate,
    accountsPayable,
    accountsReceivable,
    inventoryValue,
    staffWallets,
    formatValue
}: ReportsViewProps) {
    const totalCurrentAssets = accountsReceivable + inventoryValue;

    return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 animate-in zoom-in duration-700">
            {/* Profit & Loss */}
            <div className="bg-surface border border-border-subtle rounded-3xl p-8 shadow-2xl relative overflow-hidden group">
                <div className="absolute right-0 top-0 p-8 opacity-5">
                    <TrendingUp size={120} />
                </div>
                <div className="flex justify-between items-center mb-10 italic">
                    <h3 className="text-xl font-black text-text-main uppercase tracking-tighter">
                        Profit <span className="text-primary italic text-sm">& Loss</span>
                        <span className="text-[10px] text-text-muted normal-case ml-2">
                            ({filterMode === 'single' ? (dateRange.start === businessDate ? 'Current Session' : dateRange.start) : `${dateRange.start} → ${dateRange.end}`})
                        </span>
                    </h3>
                    <span className="text-[9px] font-black text-text-muted uppercase tracking-widest opacity-60">Real-time Performance</span>
                </div>
                <div className="space-y-4">
                    <ReportLine label="Gross Sales (Revenue)" value={pnlData.revenue} color="text-green-500" />
                    <ReportLine label="Tax Liability" value={-pnlData.tax} color="text-orange-500" />
                    <ReportLine label="Cost of Goods (COGS)" value={-pnlData.cogs} color="text-red-400" />
                    <div className="h-[1px] bg-border-subtle/50 my-1" />
                    <ReportLine label="Gross Profit" value={pnlData.grossProfit} color="text-primary font-black scale-105" />
                    <ReportLine label="Operating Expenses" value={-pnlData.opEx} color="text-red-500" />
                    <div className="h-px bg-border-subtle my-2" />
                    <ReportLine label="Net Operating Income" value={pnlData.netProfit} highlighted color={pnlData.netProfit >= 0 ? 'text-green-500' : 'text-red-500'} />

                    {pnlData.purchases > 0 && (
                        <div className="mt-4 p-3 bg-surface-light/50 border border-border-subtle rounded-xl flex items-center justify-between">
                            <div className="flex flex-col">
                                <span className="text-[8px] font-black text-text-muted uppercase tracking-widest leading-none mb-1">Manual Stock Purchases</span>
                                <span className="text-[7px] text-text-muted italic opacity-60">Handled as Inventory Asset Movement</span>
                            </div>
                            <span className="text-[10px] font-black text-text-main italic">{formatValue(pnlData.purchases)}</span>
                        </div>
                    )}
                </div>
            </div>

            {/* Financial Health / Balance Sheet Lite */}
            <div className="bg-surface border border-border-subtle rounded-3xl p-8 shadow-2xl relative overflow-hidden group">
                <div className="absolute right-0 top-0 p-8 opacity-5">
                    <FileBarChart size={120} />
                </div>
                <div className="flex justify-between items-center mb-10 italic">
                    <h3 className="text-xl font-black text-text-main uppercase tracking-tighter">
                        Balance Sheet <span className="text-blue-500 italic text-sm">Summary</span>
                    </h3>
                    <span className="text-[9px] font-black text-text-muted uppercase tracking-widest opacity-60">Current Assets & Liabilities</span>
                </div>

                <div className="space-y-8">
                    <div className="space-y-4">
                        <div className="flex justify-between items-center">
                            <h4 className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Liquid & Current Assets</h4>
                            <span className="text-[10px] font-black text-text-main uppercase">{formatValue(totalCurrentAssets)}</span>
                        </div>
                        <div className="grid grid-cols-1 gap-4">
                            <AssetRow label="Customer Receivables" value={accountsReceivable} total={totalCurrentAssets} color="bg-green-500" />
                            <AssetRow label="Closing Inventory (Estimated)" value={inventoryValue} total={totalCurrentAssets} color="bg-blue-500" />
                        </div>
                    </div>

                    <div className="h-px bg-border-subtle" />

                    <div className="space-y-4">
                        <div className="flex justify-between items-center">
                            <h4 className="text-[10px] font-black text-red-500 uppercase tracking-[0.2em]">Operational Liabilities</h4>
                            <span className="text-[10px] font-black text-text-main uppercase">{formatValue(accountsPayable + staffWallets)}</span>
                        </div>
                        <div className="grid grid-cols-1 gap-4">
                            <AssetRow label="Vendor Payables" value={accountsPayable} total={accountsPayable + staffWallets} color="bg-orange-500" />
                            <AssetRow label="Payroll/Wallet Liability" value={staffWallets} total={accountsPayable + staffWallets} color="bg-red-500" />
                        </div>
                    </div>
                </div>

                <div className="mt-10 p-5 bg-blue-500/5 rounded-2xl border border-blue-500/20 text-center">
                    <p className="text-[10px] font-black text-blue-500 uppercase tracking-widest mb-1 italic">Financial Protocol Status</p>
                    <p className="text-[8px] font-black text-text-muted uppercase tracking-widest opacity-60">System Balanced • Real-time Sync Active</p>
                </div>
            </div>
        </div>
    );
}
