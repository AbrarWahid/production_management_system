export default function ApplicationLogo({ className = '' }) {
    return (
        <div className={`flex items-center gap-2.5 group ${className}`}>
            <div className="relative flex items-center justify-center w-10 h-10 bg-white rounded-xl shadow-sm border border-zinc-200/60 transition-transform duration-300 group-hover:scale-105 group-hover:-rotate-3">
                <img src="/images/logo-polman.png" alt="Polman Logo" className="w-7 h-7 object-contain drop-shadow-sm" />
            </div>
            <span className="font-extrabold text-xl tracking-[-0.03em] text-zinc-900 flex items-center">
                Produksi<span className="text-zinc-400 font-semibold ml-0.5">Polman</span><span className="text-blue-600 font-black">.</span>
            </span>
        </div>
    );
}
