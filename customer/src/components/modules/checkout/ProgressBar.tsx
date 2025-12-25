export default function ProgressBar() {
    return (
        <div className="flex flex-col gap-3 min-w-[200px] md:min-w-[350px]">
            <div className="flex justify-between text-xs font-black text-muted uppercase tracking-widest">
                <span className="text-primary">Cart</span>
                <span className="text-primary">Details</span>
                <span className="text-muted/40">Success</span>
            </div>
            <div className="h-2 w-full rounded-full bg-dark/5 overflow-hidden border border-dark/5 p-0.5">
                <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-primary to-primary-light shadow-sm shadow-primary/20 transition-all duration-1000 ease-out"></div>
            </div>
        </div>
    );
}
