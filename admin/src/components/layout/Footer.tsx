export default function Footer() {
    return (
        <footer className="bg-dark text-text-main py-10 border-t border-border-subtle">
            <div className="px-10 flex flex-col md:flex-row justify-between items-center gap-4">
                <p className="text-xs text-text-muted font-black uppercase tracking-widest">© 2024 Tech Dine — Powered by <span className="text-primary hover:underline cursor-pointer">FlowSaas</span></p>
            </div>
        </footer>
    );
}
