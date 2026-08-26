export default function ApplicationLogo(props) {
    return (
        <div className={`flex items-center gap-3 ${props.className}`}>
            <img src="/images/logo-polman.png" alt="Polman Logo" className="w-9 h-9 object-contain drop-shadow-sm" />
            <span className="font-bold text-xl tracking-tight text-slate-900">Produksi Polman</span>
        </div>
    );
}
