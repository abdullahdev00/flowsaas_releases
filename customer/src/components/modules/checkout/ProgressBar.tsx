export default function ProgressBar() {
    return (
        <div className="flex flex-col gap-3 min-w-[200px] md:min-w-[350px]">
            <div className="flex justify-between text-xs font-semibold text-gray-400 uppercase tracking-widest">
                <span className="text-primary">Cart</span>
                <span className="text-primary">Details</span>
                <span className="text-gray-600">Confirm</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-surface overflow-hidden border border-white/5">
                <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-[#D4AF37] to-[#E5C558] shadow-[0_0_10px_rgba(212,175,55,0.5)]"></div>
            </div>
        </div>
    );
}
